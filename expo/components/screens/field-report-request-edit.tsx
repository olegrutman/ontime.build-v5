import { SymbolView } from "expo-symbols";
import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { Choice } from "@/components/choice";
import { Toggle } from "@/components/native/Toggle";
import { ActionBar, Group, OptionCard, StepIntro } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { askFieldReportNow, deleteFieldReportRequest, getFieldReportRequests, saveFieldReportRequest } from "@/lib/api.gen";
import { type RequestDraft, draftFromRow, draftProblem, firstLaterHour, jobsOf, newDraft, pickJob, saveInput, stepHour, toggleDay, withSendTime } from "@/lib/field-report-requests";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

/** An hour with the hour before and after one tap away; an arrow that has nowhere to go is dimmed. */
function HourStepper({ label, text, onEarlier, onLater }: { label: string; text: string; onEarlier: (() => void) | null; onLater: (() => void) | null }) {
  const colors = useThemeColors();
  const arrow = (direction: "Earlier" | "Later", onPress: (() => void) | null) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${direction.toLowerCase()}`}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress ?? undefined}
      className={cn("h-[44px] w-[44px] items-center justify-center rounded-control bg-secondary active:bg-muted", !onPress && "opacity-40")}
    >
      <SymbolView {...symbolProps(direction === "Earlier" ? "minus" : "plus", { android: direction === "Earlier" ? "remove" : "add" })} size={18} tintColor={colors.foreground} style={{ width: 18, height: 18 }} />
    </Pressable>
  );
  return (
    <View className="flex-row items-center gap-item">
      {arrow("Earlier", onEarlier)}
      <Text accessibilityLabel={`${label} ${text}`} className="min-w-[96px] text-center font-mono text-[17px] leading-[22px]">
        {text}
      </Text>
      {arrow("Later", onLater)}
    </View>
  );
}

/** The website's request editor: which job, which hired company, who gets it, what to ask for, when and how. */
export function FieldReportRequestEditScreen({ id, projectId, companyId }: { id: string; projectId?: string; companyId?: string }) {
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const { load, refresh } = useLoad(getFieldReportRequests, "Couldn't load this request. Check your connection.");
  const setup = load.state === "ready" ? load.data : null;
  const isNew = id === "new";
  const [draft, setDraft] = useState<RequestDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  // The draft starts once from what was loaded; a quiet refresh never overwrites what the person is typing.
  useEffect(() => {
    if (!setup || draft) return;
    if (isNew) return setDraft(newDraft(setup, { projectId, companyId }));
    const row = setup.sent.find((item) => item.id === id);
    if (row) setDraft(draftFromRow(row));
  }, [setup, draft, isNew, id, projectId, companyId]);

  const missing = setup && !isNew && !setup.sent.some((item) => item.id === id) && !draft;
  const edit = (next: RequestDraft) => {
    setProblem(null);
    setDraft(next);
  };
  const hourLabel = (value: string) => setup?.hours.find((hour) => hour.value === value)?.label ?? value;
  const companies = setup && draft ? setup.targets.filter((target) => target.projectId === draft.projectId) : [];
  const target = draft ? companies.find((item) => item.companyId === draft.targetCompanyId) : undefined;
  const saved = setup && draft?.id ? setup.sent.find((item) => item.id === draft.id) : undefined;

  const run = async (work: () => Promise<string>, failure: string, leave: boolean) => {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const message = await work();
      success();
      toast.show({ message, symbol: "checkmark" });
      if (leave) return router.back();
    } catch (error) {
      setProblem(decisionFailure(error, failure));
    }
    setSaving(false);
  };
  const save = () => {
    if (!draft) return;
    const wrong = draftProblem(draft);
    const input = saveInput(draft);
    if (wrong || !input) return setProblem(wrong ?? "This kind of request can only be changed on the website.");
    void run(async () => (await saveFieldReportRequest(input), "Request saved"), "The request wasn't saved. Check your connection and try again.", true);
  };

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "", headerBackTitle: "Requests", headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.primary }} />
      <ScrollView className="flex-1" contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}>
        <StepIntro title={isNew ? "New request" : "Edit request"} detail="Who to ask, on which job, what for, when and how." />
        {load.state === "loading" ? <ListSkeleton label="Loading the request" /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        {missing ? <Text className="pt-group">This request is no longer there.</Text> : null}
        {setup && isNew && !setup.targets.length ? <Text className="pt-group">You have no hired companies on active jobs yet, so there is nobody to ask.</Text> : null}
        {setup && draft && (!isNew || setup.targets.length > 0) ? (
          <View>
            <Group title="Which job">
              {isNew ? (
                <View accessibilityRole="radiogroup" accessibilityLabel="Which job" className="gap-stack">
                  {jobsOf(setup.targets).map((job) => (
                    <OptionCard key={job.id} title={job.name} selected={draft.projectId === job.id} onPress={() => edit(pickJob(draft, setup.targets, job.id))} />
                  ))}
                </View>
              ) : (
                <Text className="font-body-semibold">{saved?.project ?? "This job"}</Text>
              )}
            </Group>
            <Group title="Who · company you hired">
              {isNew ? (
                draft.projectId ? (
                  <View accessibilityRole="radiogroup" accessibilityLabel="Company you hired" className="gap-stack">
                    {companies.map((company) => (
                      <OptionCard key={company.companyId} title={company.company} selected={draft.targetCompanyId === company.companyId} onPress={() => edit({ ...draft, targetCompanyId: company.companyId, recipientUserId: null })} />
                    ))}
                  </View>
                ) : (
                  <Text variant="caption">Choose a job first.</Text>
                )
              ) : (
                <Text className="font-body-semibold">{saved?.company ?? "This company"}</Text>
              )}
            </Group>
            {target ? (
              <Group title="Send to">
                <View accessibilityRole="radiogroup" accessibilityLabel="Send to" className="gap-stack">
                  <OptionCard title={target.leadName ? `${target.leadName} · lead on this job` : "Their people on this job"} selected={draft.recipientUserId === null} onPress={() => edit({ ...draft, recipientUserId: null })} />
                  {target.people.map((person) => (
                    <OptionCard key={person.userId} title={person.name} selected={draft.recipientUserId === person.userId} onPress={() => edit({ ...draft, recipientUserId: person.userId })} />
                  ))}
                </View>
              </Group>
            ) : null}
            <Group title="What to ask for">
              <View accessibilityRole="radiogroup" accessibilityLabel="What to ask for" className="gap-stack">
                {setup.kinds.map((kind) => (
                  <OptionCard key={kind.value} title={kind.label} selected={draft.kind === kind.value} onPress={() => edit({ ...draft, kind: kind.value })} />
                ))}
              </View>
            </Group>
            <Group title="When · Mountain time">
              <View accessibilityLabel="Days" className="flex-row gap-inline">
                {setup.days.map((day) => {
                  const on = draft.days.includes(day.value);
                  return (
                    <Pressable
                      key={day.value}
                      accessibilityRole="checkbox"
                      accessibilityLabel={day.label}
                      accessibilityState={{ checked: on }}
                      aria-checked={on}
                      onPress={() => edit({ ...draft, days: toggleDay(draft.days, day.value) })}
                      className={cn("min-h-[44px] flex-1 items-center justify-center rounded-control", on ? "bg-primary active:bg-primary/90" : "bg-secondary active:bg-muted")}
                    >
                      <Text className={cn("font-body-semibold text-[15px] leading-[20px]", on ? "text-primary-foreground" : "text-foreground")}>{day.short}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <HourStepper
                label="Time"
                text={hourLabel(draft.sendTime)}
                onEarlier={stepHour(setup.hours, draft.sendTime, -1) ? () => edit(withSendTime(draft, stepHour(setup.hours, draft.sendTime, -1) ?? draft.sendTime)) : null}
                onLater={stepHour(setup.hours, draft.sendTime, 1) ? () => edit(withSendTime(draft, stepHour(setup.hours, draft.sendTime, 1) ?? draft.sendTime)) : null}
              />
            </Group>
            <Group title="How" note="Always shown in the app. Texts reach only people who signed up for text alerts themselves.">
              <OptionCard many title="Text" selected={draft.viaText} onPress={() => edit({ ...draft, viaText: !draft.viaText })} />
              <OptionCard many title="Email" selected={draft.viaEmail} onPress={() => edit({ ...draft, viaEmail: !draft.viaEmail })} />
            </Group>
            <Group title="If the report is missing">
              <Toggle label="Skip if today's report is already in" value={draft.skipIfSubmitted} onChange={(skipIfSubmitted) => edit({ ...draft, skipIfSubmitted })} />
              <Toggle
                label="Ask again and tell me"
                {...(firstLaterHour(setup.hours, draft.sendTime) ? {} : { detail: "No later hour is left today." })}
                value={draft.followupTime !== null}
                disabled={!firstLaterHour(setup.hours, draft.sendTime)}
                onChange={(on) => edit({ ...draft, followupTime: on ? firstLaterHour(setup.hours, draft.sendTime) : null })}
              />
              {draft.followupTime ? (
                <HourStepper
                  label="Ask again at"
                  text={hourLabel(draft.followupTime)}
                  onEarlier={stepHour(setup.hours, draft.followupTime, -1, draft.sendTime) ? () => edit({ ...draft, followupTime: stepHour(setup.hours, draft.followupTime ?? "", -1, draft.sendTime) }) : null}
                  onLater={stepHour(setup.hours, draft.followupTime, 1, draft.sendTime) ? () => edit({ ...draft, followupTime: stepHour(setup.hours, draft.followupTime ?? "", 1, draft.sendTime) }) : null}
                />
              ) : null}
            </Group>
            {draft.id ? (
              <Group title="This request">
                <Button variant="tinted" disabled={saving} onPress={() => void run(async () => (await askFieldReportNow({ id: draft.id ?? "" })).message, "The request wasn't sent. Check your connection and try again.", false)}>
                  Ask now
                </Button>
                {confirmRemove ? (
                  <View className="gap-stack rounded-card bg-card p-inset">
                    <Text>Remove this request? Nothing more is sent for this company on this job until you set up a new one.</Text>
                    <View className="flex-row gap-stack">
                      <Button variant="tinted" className="flex-1" onPress={() => setConfirmRemove(false)}>
                        Keep it
                      </Button>
                      <Pressable
                        accessibilityRole="button"
                        disabled={saving}
                        onPress={() => void run(async () => (await deleteFieldReportRequest({ id: draft.id ?? "" }), "Request removed"), "The request wasn't removed. Check your connection and try again.", true)}
                        className="min-h-[44px] flex-1 items-center justify-center rounded-control bg-destructive px-4 py-3 active:opacity-90"
                      >
                        <Text className="font-body-semibold text-destructive-foreground">Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Button variant="ghost" onPress={() => setConfirmRemove(true)}>
                    Remove request
                  </Button>
                )}
              </Group>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      {setup && draft && (!isNew || setup.targets.length > 0) ? (
        <ActionBar problem={problem} saving={saving}>
          <Button variant="accent" className="flex-1" onPress={save}>
            Save request
          </Button>
        </ActionBar>
      ) : null}
    </View>
  );
}
