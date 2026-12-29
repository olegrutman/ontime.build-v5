import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionBar } from "@/components/order-create-parts";
import { Pill } from "@/components/pill";
import { ListRow, ListSkeleton, LoadFailed, RowSeparator, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { answerRfi, closeRfi, getRfi, voidRfi } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { dayLabel } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { answerProblem, momentLabel, type Rfi, rfiTone } from "@/lib/rfis";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** One RFI as on the website: who asked whom, the orders it holds up, the question, and the answer or the place to give it. */
export function RfiScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const fetcher = useCallback(() => getRfi({ id }), [id]);
  const { load, refreshing, refresh, setData } = useLoad(fetcher, "Couldn't load this RFI. Check your connection.", "This RFI isn't available to your account.");
  const rfi: Rfi | null = load.state === "ready" ? load.data : null;

  const [answer, setAnswer] = useState("");
  const [voiding, setVoiding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const run = async (action: () => Promise<Rfi>, message: string, failed: string) => {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const saved = await action();
      setData(() => saved);
      setVoiding(false);
      setAnswer("");
      success();
      toast.show({ message, symbol: "checkmark" });
    } catch (error) {
      setProblem(decisionFailure(error, failed));
    } finally {
      setSaving(false);
    }
  };
  const submitAnswer = () => {
    const wrong = answerProblem(answer);
    if (wrong) return setProblem(wrong);
    void run(() => answerRfi({ id, answer: answer.trim() }), "Answer submitted", "The answer wasn't sent. Check your connection and try again.");
  };

  const facts = rfi
    ? [
        { label: "From", value: rfi.fromCompany ?? "—" },
        { label: "To", value: rfi.toCompany ?? "—" },
        ...(rfi.askedAt ? [{ label: "Asked", value: dayLabel(rfi.askedAt) ?? "—" }] : []),
        ...(rfi.dueDate ? [{ label: "Due", value: dayLabel(rfi.dueDate) ?? "—" }] : []),
      ]
    : [];
  const actions = rfi?.actions;
  const hasActions = !!actions && (actions.canAnswer || actions.canClose || actions.canVoid);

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
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (hasActions ? 0 : insets.bottom) + space.group }]}
      >
        <View className="px-margin">
          {load.state === "loading" ? <ListSkeleton label="Loading this RFI" /> : null}
          {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          {rfi ? (
            <View>
              <Text variant="caption" className="font-body-medium">
                {rfi.projectName}
              </Text>
              <View className="mt-stack flex-row flex-wrap items-center gap-inline">
                <Text className="font-mono text-[15px] leading-[20px] text-muted-foreground">{rfi.number}</Text>
                <Pill tone={rfiTone(rfi.tone)}>{rfi.statusLabel}</Pill>
                <Pill>{rfi.urgency}</Pill>
              </View>
              <Text accessibilityRole="header" className="mt-stack font-heading-heavy text-[30px] leading-[36px]">
                {rfi.title}
              </Text>
            </View>
          ) : null}
        </View>

        {rfi ? (
          <View>
            <View className="pt-item">
              {facts.map((fact, index) => (
                <View key={fact.label}>
                  {index > 0 ? <RowSeparator /> : null}
                  <View className="min-h-[44px] flex-row items-start gap-item px-margin py-item">
                    <Text className="w-[72px] text-muted-foreground">{fact.label}</Text>
                    <Text className="flex-1 text-right font-body-semibold">{fact.value}</Text>
                  </View>
                </View>
              ))}
            </View>

            {rfi.blockedOrders.length > 0 ? (
              <View>
                <SectionTitle>{`Blocking ${rfi.blockedOrders.length} order${rfi.blockedOrders.length > 1 ? "s" : ""}`}</SectionTitle>
                {rfi.blockedOrders.map((order, index) => (
                  <View key={order.id}>
                    {index > 0 ? <RowSeparator /> : null}
                    <ListRow
                      title={order.number}
                      detail={order.title}
                      opens="screen"
                      label={`${order.number}, ${order.title}`}
                      onPress={() => router.push({ pathname: "/order/[id]", params: { id: order.id } })}
                    />
                  </View>
                ))}
              </View>
            ) : null}

            <SectionTitle>Question</SectionTitle>
            <Text className="px-margin">{rfi.question}</Text>

            <SectionTitle>Answer</SectionTitle>
            <View className="px-margin">
              {rfi.answer ? (
                <View className="gap-stack">
                  <Text>{rfi.answer}</Text>
                  {rfi.answeredAt ? <Text variant="caption">{`Answered on ${momentLabel(rfi.answeredAt)}`}</Text> : null}
                </View>
              ) : actions?.canAnswer ? (
                <Input
                  className="min-h-[132px] bg-card"
                  multiline
                  textAlignVertical="top"
                  value={answer}
                  onChangeText={(value) => {
                    setAnswer(value);
                    setProblem(null);
                  }}
                  maxLength={5000}
                  placeholder="Type your answer…"
                  accessibilityLabel="Your answer"
                />
              ) : (
                <Text className="text-muted-foreground">{rfi.status === "void" ? "This RFI was voided before it was answered." : "Awaiting response…"}</Text>
              )}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {rfi && actions && hasActions ? (
        <ActionBar problem={problem} saving={saving}>
          {voiding ? (
            <View className="flex-1 gap-item">
              <Text className="font-body-semibold">Void this RFI? This cannot be undone.</Text>
              <View className="flex-row items-center gap-stack">
                <Button
                  variant="ghost"
                  className="min-w-[96px]"
                  onPress={() => {
                    setProblem(null);
                    setVoiding(false);
                  }}
                >
                  Cancel
                </Button>
                <Button variant="default" className="flex-1" onPress={() => void run(() => voidRfi({ id }), "RFI voided", "The RFI wasn't voided. Check your connection and try again.")}>
                  Void RFI
                </Button>
              </View>
            </View>
          ) : (
            <>
              {actions.canVoid ? (
                <Button
                  variant={actions.canAnswer ? "ghost" : "tinted"}
                  className={actions.canAnswer ? "min-w-[72px]" : "flex-1"}
                  onPress={() => {
                    setProblem(null);
                    setVoiding(true);
                  }}
                >
                  Void
                </Button>
              ) : null}
              {actions.canClose ? (
                <Button variant="accent" className="flex-1" onPress={() => void run(() => closeRfi({ id }), "RFI closed", "The RFI wasn't closed. Check your connection and try again.")}>
                  Close RFI
                </Button>
              ) : null}
              {actions.canAnswer ? (
                <Button variant="accent" className="flex-1" onPress={submitAnswer}>
                  Submit Answer
                </Button>
              ) : null}
            </>
          )}
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
