import { Stack, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { ActionBar } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ApiError, removeFinishingCosts, saveFinishingCosts } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { costProblem, forgetReports, parseReportKey, reportFigures } from "@/lib/reports";
import { space, useThemeColors } from "@/lib/theme";
import { useReport } from "@/lib/use-report";

const mono = { fontVariant: ["tabular-nums" as const] };

/**
 * A project's finishing costs: what the report worked out from saved records, and the company's own number in its
 * place when it knows better. Saving changes only this forecast, never an expense or a contract.
 */
export function ReportFinishingScreen({ projectId, q }: { projectId: string; q: string | undefined }) {
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const query = parseReportKey(q);
  const { report, failure, reload } = useReport(query);
  const project = reportFigures(report, query)?.projects.find((item) => item.id === projectId) ?? null;
  const finishing = project?.finishing ?? null;

  const [open, setOpen] = useState(false);
  const [cost, setCost] = useState("");
  const [pendingCost, setPendingCost] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [filled, setFilled] = useState(false);

  // The saved number fills the form once, when the report arrives; typing is never overwritten by a refresh.
  useEffect(() => {
    if (!finishing || filled) return;
    setFilled(true);
    setOpen(!!finishing.saved || !finishing.calculated);
    setCost(finishing.saved?.cost ?? "");
    setPendingCost(finishing.saved?.pendingCost ?? "");
  }, [finishing, filled]);

  const done = (message: string) => {
    forgetReports();
    success();
    toast.show({ message, symbol: "checkmark" });
    router.back();
  };
  const failed = (error: unknown, fallback: string) =>
    setProblem(error instanceof ApiError && error.status === 400 ? error.message : error instanceof ApiError && error.status === 403 ? "Your account can't change this project's finishing costs." : fallback);

  const save = async () => {
    if (!query) return;
    const wrong = costProblem(cost, pendingCost);
    if (wrong) return setProblem(wrong);
    setSaving(true);
    setProblem(null);
    try {
      await saveFinishingCosts({ projectId, end: query.end, cost: cost.trim(), ...(pendingCost.trim() ? { pendingCost: pendingCost.trim() } : {}) });
      done("Finishing costs saved");
    } catch (error) {
      failed(error, "Couldn't save the finishing costs. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    setSaving(true);
    setProblem(null);
    try {
      await removeFinishingCosts({ projectId });
      done(finishing?.calculated ? "Using the calculated amount" : "Your number was removed");
    } catch (error) {
      failed(error, "Couldn't remove your number. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "Back",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
        }}
      />
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}
      >
        <View className="gap-item px-margin">
          <ScreenTitle {...(project ? { eyebrow: project.name } : {})}>Finishing costs</ScreenTitle>
          {!query || (report && !project) ? <Text className="text-muted-foreground">This project isn't part of the report. Go back and open it again.</Text> : null}
          {!report && !failure && query ? <ListSkeleton label="Loading the finishing costs" /> : null}
          {failure && !report ? <LoadFailed message={failure.message} onRetry={failure.canRetry ? () => void reload("auto") : undefined} /> : null}
        </View>

        {finishing ? (
          <View className="gap-item pt-item">
            {finishing.calculated ? (
              <View className="mx-margin gap-stack rounded-card bg-card p-inset">
                <View className="flex-row items-baseline gap-item">
                  <Text variant="caption" className="flex-1 font-body-semibold uppercase tracking-wide">
                    Calculated from your records
                  </Text>
                  <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                    {finishing.calculated.status}
                  </Text>
                </View>
                {finishing.calculated.lines.map((line) => (
                  <View key={line.label} className="flex-row items-baseline gap-item">
                    <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">{line.label}</Text>
                    <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
                      {line.value}
                    </Text>
                  </View>
                ))}
                <View className="flex-row items-baseline gap-item">
                  <Text className="flex-1 font-body-semibold">Calculated finishing costs</Text>
                  <Text className="font-mono" style={mono}>
                    {finishing.calculated.total}
                  </Text>
                </View>
                <Text variant="caption">{finishing.calculated.note}</Text>
              </View>
            ) : null}
            {finishing.missingNote ? <Text className="px-margin text-muted-foreground">{finishing.missingNote}</Text> : null}
            {finishing.savedNote ? <Text className="px-margin">{finishing.savedNote}</Text> : null}

            {open ? (
              <View className="gap-item px-margin">
                <Text variant="caption">{finishing.entryNote}</Text>
                <View className="gap-inline">
                  <Text className="font-body-semibold text-[15px] leading-[20px]">Expected remaining costs ($)</Text>
                  <Input
                    accessibilityLabel="Expected remaining costs ($)"
                    keyboardType="decimal-pad"
                    value={cost}
                    editable={!saving}
                    onChangeText={(text) => {
                      setCost(text);
                      setProblem(null);
                    }}
                  />
                </View>
                <View className="gap-inline">
                  <Text className="font-body-semibold text-[15px] leading-[20px]">Expected pending-order costs ($)</Text>
                  <Input
                    accessibilityLabel="Expected pending-order costs ($)"
                    keyboardType="decimal-pad"
                    value={pendingCost}
                    editable={!saving}
                    onChangeText={(text) => {
                      setPendingCost(text);
                      setProblem(null);
                    }}
                  />
                  <Text variant="caption">Optional. Leave empty to use the calculated cost of pending orders when there is one.</Text>
                </View>
                {finishing.removeLabel ? (
                  <Button variant="tinted" disabled={saving} onPress={() => void remove()}>
                    {finishing.removeLabel}
                  </Button>
                ) : null}
              </View>
            ) : (
              <View className="px-margin">
                <Button variant="tinted" onPress={() => setOpen(true)}>
                  Use my own number instead
                </Button>
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
      {finishing && open ? (
        <ActionBar problem={problem} saving={saving}>
          <Button variant="accent" className="flex-1" onPress={() => void save()}>
            Save finishing costs
          </Button>
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
