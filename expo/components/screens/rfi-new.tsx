import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { Choice } from "@/components/choice";
import { DateField } from "@/components/native/DateField";
import { ActionBar, Group, OptionCard, StepIntro } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { createRfi, listProjectRfis } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { dayDate, isoDay } from "@/lib/reports";
import { emptyRfiDraft, rfiCreateInput, rfiDraftProblem, type RfiDraft } from "@/lib/rfis";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** The website's New RFI form: title, question, the company it goes to, urgency and an optional due date. */
export function RfiNewScreen({ projectId }: { projectId: string }) {
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const fetcher = useCallback(() => listProjectRfis({ id: projectId }), [projectId]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load this form. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [draft, setDraft] = useState<RfiDraft>(emptyRfiDraft);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const edit = (change: Partial<RfiDraft>) => {
    setProblem(null);
    setDraft((current) => ({ ...current, ...change }));
  };
  // With one other company on the project there is nothing to choose.
  const only = data?.recipients.length === 1 ? data.recipients[0] : undefined;
  const ready: RfiDraft = only && !draft.toCompanyId ? { ...draft, toCompanyId: only.id } : draft;
  const blocked = data && !data.canCreate ? "Your company hasn't joined this project, so it can't send an RFI here." : data && data.recipients.length === 0 ? "No other company has joined this project yet, so there is nobody to ask." : null;

  const submit = async () => {
    if (saving) return;
    const wrong = rfiDraftProblem(ready);
    if (wrong) return setProblem(wrong);
    setSaving(true);
    setProblem(null);
    try {
      const created = await createRfi(rfiCreateInput(projectId, ready));
      success();
      toast.show({ message: `${created.number} created`, symbol: "checkmark" });
      // Back from the new RFI returns to the list, not to this form.
      router.replace({ pathname: "/rfi/[id]", params: { id: created.id } });
    } catch (error) {
      setProblem(decisionFailure(error, "The RFI wasn't sent. Check your connection and try again."));
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "RFIs",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
        }}
      />
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}
      >
        <StepIntro {...(data ? { eyebrow: data.project.name } : {})} title="New RFI" detail="Ask another company on this project for the information you need." />
        {load.state === "loading" ? <ListSkeleton label="Loading the form" /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        {blocked ? <Text className="pt-group">{blocked}</Text> : null}
        {data && !blocked ? (
          <View>
            <Group title="Title">
              <Input className="bg-card" value={draft.title} onChangeText={(title) => edit({ title })} maxLength={200} placeholder="Brief subject of the question" accessibilityLabel="Title" />
            </Group>
            <Group title="Question">
              <Input
                className="min-h-[132px] bg-card"
                multiline
                textAlignVertical="top"
                value={draft.question}
                onChangeText={(question) => edit({ question })}
                maxLength={5000}
                placeholder="Describe what information you need…"
                accessibilityLabel="Question"
              />
            </Group>
            <Group title="Submit to">
              <View accessibilityRole="radiogroup" accessibilityLabel="Submit to" className="gap-stack">
                {data.recipients.map((company) => (
                  <OptionCard key={company.id} title={company.name} selected={ready.toCompanyId === company.id} onPress={() => edit({ toCompanyId: company.id })} />
                ))}
              </View>
            </Group>
            <Group title="Urgency">
              <View accessibilityRole="radiogroup" accessibilityLabel="Urgency" className="flex-row flex-wrap gap-stack">
                {data.urgencies.map((urgency) => (
                  <View key={urgency.value} className="min-w-[45%] flex-1">
                    <Choice label={urgency.label} selected={draft.urgency === urgency.value} onPress={() => edit({ urgency: urgency.value })} />
                  </View>
                ))}
              </View>
            </Group>
            <Group title="Due date (optional)">
              {draft.dueDate ? (
                <View className="gap-stack">
                  <DateField label="Due" value={dayDate(draft.dueDate)} onChange={(date) => edit({ dueDate: isoDay(date) })} />
                  <Button variant="ghost" onPress={() => edit({ dueDate: null })}>
                    Remove due date
                  </Button>
                </View>
              ) : (
                <Button variant="tinted" onPress={() => edit({ dueDate: localDay() })}>
                  Add a due date
                </Button>
              )}
            </Group>
          </View>
        ) : null}
      </ScrollView>
      {data && !blocked ? (
        <ActionBar problem={problem} saving={saving}>
          <Button variant="accent" className="flex-1" onPress={() => void submit()}>
            Submit RFI
          </Button>
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
