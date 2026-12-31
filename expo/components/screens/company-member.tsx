import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { AskFirst } from "@/components/ask-first";
import { Choice } from "@/components/choice";
import { Toggle } from "@/components/native/Toggle";
import { Group, OptionCard } from "@/components/order-create-parts";
import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { type GetCompanyTeamOutput, getCompanyTeam, removeCompanyMember, setMemberProjectAccess, transferCompanyAdmin, updateCompanyMember } from "@/lib/api.gen";
import { changedSwitches, leavesProjectEmpty, switchValues } from "@/lib/company";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type Asking = { kind: "admin" } | { kind: "remove" } | { kind: "project"; projectId: string } | null;

/** One team member, as the website's member page: job title, project access, permissions, handing over admin and removal for an admin; a read-only list for everyone else. */
export function CompanyMemberScreen({ id }: { id: string }) {
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const { load, refresh, setData } = useLoad(getCompanyTeam, "Couldn't load this person. Check your connection.");
  const team = load.state === "ready" ? load.data : null;
  const member = team?.members.find((item) => item.id === id);
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<Asking>(null);
  const first = member?.name.split(" ")[0] || "this member";

  const run = async (work: () => Promise<GetCompanyTeamOutput>, done: string, failure: string, leave = false): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    try {
      const next = await work();
      success();
      toast.show({ message: done, symbol: "checkmark" });
      if (leave) {
        router.back();
        return true;
      }
      setData(() => next);
      return true;
    } catch (error) {
      toast.show({ message: decisionFailure(error, failure) });
      return false;
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };
  const failed = "The change wasn't saved. Check your connection and try again.";
  const values = member ? switchValues(member, changed) : {};
  const unsaved = member ? changedSwitches(member, changed) : {};
  const setProject = (projectId: string, active: boolean) => void run(() => setMemberProjectAccess({ id, projectId, active }), active ? "Added to the project" : "Taken off the project", failed);

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "", headerBackTitle: "My Team", headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.primary }} />
      <ScrollView className="flex-1" contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}>
        {load.state === "loading" ? <ListSkeleton label="Loading this person" /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        {team && !member ? <Text>This person is no longer on your team.</Text> : null}
        {team && member ? (
          <View>
            <View className="flex-row flex-wrap items-center gap-stack">
              <Text accessibilityRole="header" className="font-heading text-[32px] uppercase leading-[34px]">
                {member.name}
              </Text>
              {member.mark ? <Pill>{member.mark}</Pill> : null}
            </View>
            <Text variant="caption" className="mt-inline text-[15px] leading-[20px]">
              {[member.email, member.jobTitle, member.roleLabel].filter(Boolean).join(" · ")}
            </Text>

            {member.canChangeRole ? (
              <Group title="Role">
                <View accessibilityRole="radiogroup" accessibilityLabel="Role" className="flex-row gap-stack">
                  {team.roles.map((option) => (
                    <Choice key={option.value} label={option.label} selected={member.role === option.value} disabled={busy} onPress={() => (member.role === option.value ? undefined : void run(() => updateCompanyMember({ id, role: option.value }), "Role updated", failed))} />
                  ))}
                </View>
              </Group>
            ) : null}

            {member.canEdit ? (
              <View>
                <Group title="Job title">
                  <View accessibilityRole="radiogroup" accessibilityLabel="Job title" className="gap-stack">
                    {team.jobTitles.map((title) => (
                      <OptionCard key={title} title={title} selected={member.jobTitle === title} disabled={busy} onPress={() => (member.jobTitle === title ? undefined : void run(() => updateCompanyMember({ id, jobTitle: title }), "Job title updated", failed))} />
                    ))}
                  </View>
                </Group>

                <Group title="Project access">
                  {member.seesEverything ? (
                    <Text variant="caption" className="text-[15px] leading-[20px]">Company admins always have access to every project.</Text>
                  ) : (
                    <View className="gap-stack">
                      <View accessibilityRole="radiogroup" accessibilityLabel="Project access" className="flex-row gap-stack">
                        <Choice label="All company projects" selected={member.scope === "org"} disabled={busy} onPress={() => (member.scope === "org" ? undefined : void run(() => updateCompanyMember({ id, scope: "org" }), "This person can see all company projects", failed))} />
                        <Choice label="Assigned only" selected={member.scope === "assigned"} disabled={busy} onPress={() => (member.scope === "assigned" ? undefined : void run(() => updateCompanyMember({ id, scope: "assigned" }), "This person sees only assigned projects", failed))} />
                      </View>
                      {member.scope === "assigned" ? (
                        team.projects.length ? (
                          team.projects.map((project) => {
                            const on = member.assignedProjectIds.includes(project.id);
                            return asking?.kind === "project" && asking.projectId === project.id ? (
                              <AskFirst
                                key={project.id}
                                question={`They are the only assigned person on ${project.name}. Removing them leaves nobody assigned. Continue?`}
                                cancel="Keep them"
                                confirm="Remove anyway"
                                danger
                                busy={busy}
                                onCancel={() => setAsking(null)}
                                onConfirm={() => setProject(project.id, false)}
                              />
                            ) : (
                              <OptionCard key={project.id} many title={project.name} selected={on} disabled={busy} onPress={() => (leavesProjectEmpty(member, project, !on) ? setAsking({ kind: "project", projectId: project.id }) : setProject(project.id, !on))} />
                            );
                          })
                        ) : (
                          <Text variant="caption">Your company has no active projects to assign.</Text>
                        )
                      ) : (
                        <Text variant="caption">Choose “Assigned only” to pick their projects here.</Text>
                      )}
                    </View>
                  )}
                </Group>

                <Group title="Permissions">
                  {member.permissions.map((permission) => (
                    <Toggle key={permission.key} label={permission.label} detail={permission.description} value={values[permission.key] ?? false} disabled={busy} onChange={(value) => setChanged((current) => ({ ...current, [permission.key]: value }))} />
                  ))}
                  <Button
                    variant="accent"
                    disabled={busy || Object.keys(unsaved).length === 0}
                    className={Object.keys(unsaved).length === 0 ? "opacity-50" : undefined}
                    onPress={() => void run(() => updateCompanyMember({ id, permissions: switchValues(member, changed) }), "Permissions updated", failed).then((saved) => (saved ? setChanged({}) : undefined))}
                  >
                    Save permissions
                  </Button>
                </Group>

                <Group title="Transfer admin" note="Make this person the company admin. You will lose admin privileges.">
                  {asking?.kind === "admin" ? (
                    <AskFirst
                      question={`This will make ${member.name} the company admin. You will lose all admin privileges, and you can't undo this yourself.`}
                      confirm="Yes, transfer admin"
                      danger
                      busy={busy}
                      onCancel={() => setAsking(null)}
                      onConfirm={() => void run(() => transferCompanyAdmin({ id }), "Admin transferred", "Admin wasn't transferred. Check your connection and try again.", true)}
                    />
                  ) : (
                    <Button variant="tinted" disabled={busy} onPress={() => setAsking({ kind: "admin" })}>{`Transfer admin to ${first}`}</Button>
                  )}
                </Group>

                <Group title="Remove member" note="Remove this person from your company. They will lose access to all company data.">
                  {asking?.kind === "remove" ? (
                    <AskFirst
                      question={`${member.name} will be removed from your company and lose access to all its data. This cannot be undone.`}
                      confirm="Yes, remove"
                      danger
                      busy={busy}
                      onCancel={() => setAsking(null)}
                      onConfirm={() => void run(() => removeCompanyMember({ id }), "Team member removed", "The person wasn't removed. Check your connection and try again.", true)}
                    />
                  ) : (
                    <Button variant="ghost" disabled={busy} onPress={() => setAsking({ kind: "remove" })}>{`Remove ${first}`}</Button>
                  )}
                </Group>
              </View>
            ) : (
              <Group title="Permissions">
                {member.permissions.map((permission) => (
                  <View key={permission.key} className="min-h-[44px] flex-row items-center gap-item">
                    <Text className="flex-1">{permission.label}</Text>
                    <Pill tone={permission.value ? "green" : "neutral"}>{permission.value ? "Yes" : "No"}</Pill>
                  </View>
                ))}
              </Group>
            )}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
