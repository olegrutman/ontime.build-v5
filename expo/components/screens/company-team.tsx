import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from "react-native";

import { AskFirst } from "@/components/ask-first";
import { Choice } from "@/components/choice";
import { Toggle } from "@/components/native/Toggle";
import { Pill } from "@/components/pill";
import { ListRow, ListSkeleton, LoadFailed, RowSeparator, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { type GetCompanyTeamOutput, cancelCompanyInvite, decideJoinRequest, getCompanyTeam, inviteCompanyMember, setJoinRequestsAllowed } from "@/lib/api.gen";
import { inviteProblem } from "@/lib/company";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** The website's My Team page: who is in the company, who asked to join, who was invited, and the invitation form. */
export function CompanyTeamScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const { load, refreshing, refresh, setData } = useLoad(getCompanyTeam, "Couldn't load your team. Check your connection.");
  const team = load.state === "ready" ? load.data : null;
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const run = async (work: () => Promise<GetCompanyTeamOutput>, done: string, failure: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setProblem(null);
    try {
      const next = await work();
      setData(() => next);
      success();
      toast.show({ message: done, symbol: "checkmark" });
      return true;
    } catch (error) {
      toast.show({ message: decisionFailure(error, failure) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const invite = async () => {
    if (!team) return;
    const wrong = inviteProblem(email, role, team.roles);
    if (wrong) return setProblem(wrong);
    const sent = await run(() => inviteCompanyMember({ email: email.trim(), ...(role ? { role } : {}) }), `Invitation sent to ${email.trim()}`, "The invitation wasn't sent. Check your connection and try again.");
    if (sent) {
      setEmail("");
      setRole(null);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: true, title: "", headerBackTitle: "More", headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.primary }} />
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}
      >
        <View className="px-margin">
          <Text accessibilityRole="header" className="font-heading text-[32px] uppercase leading-[34px]">
            My Team
          </Text>
          {team?.company ? <Text variant="caption" className="mt-inline text-[15px] leading-[20px]">{team.company.name}</Text> : null}
          {load.state === "loading" ? <ListSkeleton label="Loading your team" /> : null}
          {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          {team && !team.company ? <Text className="pt-group">You aren't part of a company yet.</Text> : null}
        </View>

        {team?.company && team.joinRequests.length > 0 ? (
          <View>
            <SectionTitle>{`Join requests · ${team.joinRequests.length}`}</SectionTitle>
            {team.joinRequests.map((request) => (
              <View key={request.id} className="mx-margin mb-stack gap-stack rounded-card bg-card p-inset">
                <View>
                  <Text className="font-body-semibold">{request.name}</Text>
                  <Text variant="caption">{request.detail}</Text>
                </View>
                {team.canManage ? (
                  <View className="flex-row gap-stack">
                    <Button variant="tinted" className="flex-1" disabled={busy} accessibilityLabel={`Decline ${request.name}`} onPress={() => void run(() => decideJoinRequest({ id: request.id, approve: false }), "Join request declined", "The request wasn't declined. Check your connection and try again.")}>
                      Decline
                    </Button>
                    <Button className="flex-1" disabled={busy} accessibilityLabel={`Approve ${request.name}`} onPress={() => void run(() => decideJoinRequest({ id: request.id, approve: true }), `${request.name} was added to your team`, "The request wasn't approved. Check your connection and try again.")}>
                      Approve
                    </Button>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {team?.company ? (
          <View>
            <SectionTitle>{`Members · ${team.members.length}`}</SectionTitle>
            {team.members.map((member, index) => (
              <View key={member.id}>
                {index > 0 ? <RowSeparator /> : null}
                <ListRow
                  title={member.isSelf ? `${member.name} (you)` : member.name}
                  detail={[member.jobTitle ?? member.roleLabel, member.projectsLine].filter(Boolean).join(" · ")}
                  trailing={member.mark ? <Pill>{member.mark}</Pill> : undefined}
                  opens="screen"
                  label={`${member.name}, ${member.mark ?? member.roleLabel}`}
                  onPress={() => router.push({ pathname: "/company-member/[id]", params: { id: member.id } })}
                />
              </View>
            ))}
          </View>
        ) : null}

        {team?.company && team.canManage ? (
          <View>
            <SectionTitle>Invite new member</SectionTitle>
            <View className="gap-stack px-margin">
              <Input
                className="bg-card"
                value={email}
                onChangeText={(text) => {
                  setProblem(null);
                  setEmail(text);
                }}
                placeholder="colleague@example.com"
                keyboardType="email-address"
                textContentType="emailAddress"
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="Email"
              />
              {team.roles.length > 1 ? (
                <View accessibilityRole="radiogroup" accessibilityLabel="Role" className="flex-row gap-stack">
                  {team.roles.map((option) => (
                    <Choice
                      key={option.value}
                      label={option.label}
                      selected={role === option.value}
                      onPress={() => {
                        setProblem(null);
                        setRole(option.value);
                      }}
                    />
                  ))}
                </View>
              ) : null}
              {problem ? (
                <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                  {problem}
                </Text>
              ) : null}
              <Button variant="accent" disabled={busy} onPress={() => void invite()}>
                Send invite
              </Button>
            </View>
          </View>
        ) : null}

        {team?.company && team.invites.length > 0 ? (
          <View>
            <SectionTitle>{`Pending invitations · ${team.invites.length}`}</SectionTitle>
            <View className="gap-stack px-margin">
              {team.invites.map((invite) =>
                cancelling === invite.id ? (
                  <AskFirst
                    key={invite.id}
                    question={`Cancel the invitation to ${invite.email}?`}
                    cancel="Keep it"
                    confirm="Cancel invitation"
                    danger
                    busy={busy}
                    onCancel={() => setCancelling(null)}
                    onConfirm={() => void run(() => cancelCompanyInvite({ id: invite.id }), "Invitation cancelled", "The invitation wasn't cancelled. Check your connection and try again.").then(() => setCancelling(null))}
                  />
                ) : (
                  <View key={invite.id} className="flex-row items-center gap-item rounded-card bg-card p-inset">
                    <View className="flex-1">
                      <Text className="font-body-semibold">{invite.email}</Text>
                      <Text variant="caption">{invite.detail}</Text>
                    </View>
                    {team.canManage ? (
                      <Button variant="ghost" accessibilityLabel={`Cancel the invitation to ${invite.email}`} onPress={() => setCancelling(invite.id)}>
                        Cancel
                      </Button>
                    ) : null}
                  </View>
                ),
              )}
            </View>
          </View>
        ) : null}

        {team?.company && team.canManage ? (
          <View>
            <SectionTitle>Company settings</SectionTitle>
            <View className="px-margin">
              <Toggle
                label="Let people ask to join"
                detail="People can find your company and request to join it."
                value={team.allowJoinRequests}
                disabled={busy}
                onChange={(allow) => void run(() => setJoinRequestsAllowed({ allow }), allow ? "People can ask to join" : "Join requests turned off", "The setting wasn't changed. Check your connection and try again.")}
              />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
