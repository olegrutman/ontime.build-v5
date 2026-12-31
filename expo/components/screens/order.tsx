import { Stack, useFocusEffect, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { SymbolView } from "expo-symbols";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Choice } from "@/components/choice";
import { CrewHoursReview } from "@/components/crew-hours-review";
import { CompaniesPanel, HistoryPanel, OutsidePanel, Panel, PricePanel, ProcurementPanels, WorkPanel } from "@/components/order-cards";
import { WorkActions, workHasButtons } from "@/components/order-pricing";
import { Pill } from "@/components/pill";
import { LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { approveOrder, forwardOrder, getOrder, recallOrder, sendBackOrder, sendOrder, type GetOrderOutput } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { dayLabel } from "@/lib/invoice-review";
import { decisionFailure } from "@/lib/order-failure";
import { rememberOrder, takeOrder } from "@/lib/order-pricing";
import { formatMoney, parseMarkup, priceWithMarkup } from "@/lib/order-review";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

type Order = GetOrderOutput;

// The dock's buttons, as drawn: taller, with rounder corners.
const big = "min-h-[54px] rounded-[14px]";
type Step = "idle" | "approving" | "sendingBack" | "forwarding" | "sending" | "recalling";

const STATUS: Record<string, string> = {
  draft: "Draft",
  shared: "Shared",
  work_in_progress: "Work in progress",
  closed_for_pricing: "Closed for pricing",
  submitted: "Waiting for review",
  approved: "Approved",
  rejected: "Sent back",
  contracted: "Contracted",
  completed: "Completed",
  withdrawn: "Withdrawn",
};

/** An order waiting on the person's company: what it is, its price, and the buttons to approve it or send it back. */
export function OrderScreen({ id, act }: { id: string; act?: string | undefined }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const fetcher = useCallback(() => getOrder({ id }), [id]);
  const { load, refreshing, refresh, setData } = useLoad(
    fetcher,
    "Couldn't load this order. Check your connection.",
    "This order isn't available to your account.",
  );
  const order: Order | null = load.state === "ready" ? load.data : null;
  const router = useRouter();
  useEffect(() => {
    if (order) rememberOrder(order);
  }, [order]);
  // A change saved on a form screen shows the moment the person is back; the quiet refresh then confirms it.
  useFocusEffect(
    useCallback(() => {
      const changed = takeOrder(id);
      if (changed) setData(() => changed);
    }, [id, setData]),
  );

  const [step, setStep] = useState<Step>("idle");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [billOwner, setBillOwner] = useState(true);
  const [markup, setMarkup] = useState("");
  const [notBilledReason, setNotBilledReason] = useState("");
  const [note, setNote] = useState("");

  const show = (next: Step) => {
    setProblem(null);
    setStep(next);
  };

  const markupValue = parseMarkup(markup);
  const sender = order?.fromCompany ?? "the sender";

  const approve = async () => {
    if (!order || saving) return;
    if (order.review.asksOwnerBilling && billOwner && markupValue === null) {
      setProblem("Enter your markup as a percent, such as 15. Enter 0 to bill the owner at cost.");
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const reason = notBilledReason.trim();
      const saved = await approveOrder({
        id: order.id,
        ...(order.review.asksOwnerBilling ? { billOwner } : {}),
        ...(order.review.asksOwnerBilling && billOwner && markupValue !== null ? { ownerMarkupPercent: markupValue } : {}),
        ...(order.review.asksOwnerBilling && !billOwner && reason ? { notBilledReason: reason } : {}),
      });
      setData(() => saved);
      setStep("idle");
      success();
      toast.show({ message: saved.status === "approved" ? "Order approved" : "Crew work approved", symbol: "checkmark" });
    } catch (error) {
      setProblem(decisionFailure(error, "The approval didn't save. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  const sendBack = async () => {
    if (!order || saving) return;
    if (!note.trim()) {
      setProblem(`Write what ${sender} needs to fix.`);
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const saved = await sendBackOrder({ id: order.id, note: note.trim() });
      setData(() => saved);
      setStep("idle");
      setNote("");
      toast.show({ message: `Sent back to ${sender}`, symbol: "arrow.uturn.backward" });
    } catch (error) {
      setProblem(decisionFailure(error, "The order wasn't sent back. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  const forwardTo = order?.forward?.toCompany ?? "the General Contractor";
  const forward = async () => {
    if (!order || saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const saved = await forwardOrder({ id: order.id });
      setData(() => saved);
      setStep("idle");
      success();
      toast.show({ message: `Sent to ${forwardTo} for approval`, symbol: "paperplane.fill" });
    } catch (error) {
      setProblem(decisionFailure(error, "The order wasn't sent. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  const send = async () => {
    if (!order || !order.send || saving) return;
    const to = order.send.toCompany;
    setSaving(true);
    setProblem(null);
    try {
      const saved = await sendOrder({ id: order.id });
      setData(() => saved);
      setStep("idle");
      success();
      toast.show({ message: to ? `Sent to ${to}` : "Sent", symbol: "paperplane.fill" });
    } catch (error) {
      setProblem(decisionFailure(error, "The order wasn't sent. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  const recall = async () => {
    if (!order || saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const saved = await recallOrder({ id: order.id });
      setData(() => saved);
      setStep("idle");
      toast.show({ message: "Recalled. It's a draft again.", symbol: "arrow.uturn.backward" });
    } catch (error) {
      setProblem(decisionFailure(error, "The order wasn't recalled. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  const sheet = order?.sheet ?? null;
  // The price shown at the top: the one in front of a reviewer, otherwise this company's own figure for the order.
  const price =
    order?.amount != null && order.amountLabel
      ? { label: order.amountLabel, amount: order.amount }
      : sheet?.total != null
        ? { label: sheet.totalLabel, amount: sheet.total }
        : null;
  const canForward = order?.forward?.canSend === true;
  const canSend = order?.send?.canSend === true;
  const canRecall = !!order?.recall;
  const hasActions = !!order && (order.review.canApprove || order.review.canSendBack || canForward || canSend || canRecall);
  // The whole order's work buttons take the bottom of the screen when no price action needs it; otherwise they sit in The work card.
  const work = order?.priceEntry && order.sheet ? order.priceEntry.work : null;
  const workDocked = !!work && !hasActions && workHasButtons(work);
  const docked = hasActions || workDocked;
  const waitingOnYou = !!order && (order.review.canApprove || order.review.canSendBack);
  // "Approve" on a Today card lands here with the approval step already open.
  const wantsApproval = act === "approve" && !!order?.review.canApprove;
  useEffect(() => {
    if (wantsApproval) setStep((current) => (current === "idle" ? "approving" : current));
  }, [wantsApproval]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: insets.top + space.stack, paddingBottom: (docked ? 0 : insets.bottom) + space.group }]}
      >
        <View className="px-margin">
          <View className="mb-stack flex-row items-center justify-between gap-item">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={8}
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
              className="min-h-[44px] flex-1 flex-row items-center gap-inline active:opacity-60"
            >
              <SymbolView {...symbolProps("chevron.left")} size={22} tintColor={colors.mutedForeground} style={{ width: 22, height: 22 }} />
              <Text numberOfLines={1} className="font-body-semibold text-[15px] leading-[20px] text-muted-foreground">
                {order ? (order.kind.toLowerCase().startsWith("work") ? "Work Orders" : "Change Orders") : "Back"}
              </Text>
            </Pressable>
            {order ? (
              <Pill tone={waitingOnYou ? "amber" : order.status === "approved" || order.status === "completed" || order.status === "contracted" ? "green" : "neutral"}>
                {waitingOnYou ? "Waiting on you" : (STATUS[order.status] ?? "Other")}
              </Pill>
            ) : null}
          </View>
          {load.state === "loading" ? (
            <View accessibilityLabel="Loading this order" className="gap-item">
              <View className="h-[18px] w-1/2 rounded-control bg-muted" />
              <View className="h-[40px] w-3/4 rounded-control bg-muted" />
              <View className="mt-group h-[44px] w-1/2 rounded-control bg-muted" />
              <View className="mt-group h-[56px] rounded-control bg-muted" />
              <View className="h-[56px] rounded-control bg-muted" />
            </View>
          ) : null}
          {load.state === "failed" ? (
            <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
          ) : null}
          {order ? (
            <View>
              <Text className="font-mono text-[13px] uppercase leading-[18px] text-muted-foreground">{[order.number ?? order.kind, order.pricing].filter(Boolean).join(" · ")}</Text>
              <Text accessibilityRole="header" className="mt-inline font-heading text-[30px] uppercase leading-[32px]">
                {order.title}
              </Text>
              <View className="mt-[6px] flex-row items-start gap-[6px]">
                <SymbolView {...symbolProps("mappin.and.ellipse", { android: "location_on" })} size={15} tintColor={colors.mutedForeground} style={{ width: 15, height: 15, marginTop: 2 }} />
                <Text className="flex-1 text-[14px] leading-[19px] text-muted-foreground">
                  {[order.location ?? order.projectName, order.fromCompany ? `from ${order.fromCompany}` : null, order.toCompany ? `to ${order.toCompany}` : null, order.createdAt ? dayLabel(order.createdAt) : null]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
              {order.reason || order.reasonNote ? (
                <Text className="mt-stack text-[14px] leading-[19px] text-muted-foreground">
                  {order.reason ? <Text className="font-body-semibold text-[14px] leading-[19px] text-foreground">{order.reason}</Text> : null}
                  {order.reason && order.reasonNote ? " · " : ""}
                  {order.reasonNote ?? ""}
                </Text>
              ) : null}
              {order.review.note ? <Text className="mt-inset">{order.review.note}</Text> : null}
              {order.forward?.note ? <Text className="mt-inset">{order.forward.note}</Text> : null}
              {order.send?.note ? <Text className="mt-inset">{order.send.note}</Text> : null}
            </View>
          ) : null}
        </View>

        {order ? <PricePanel order={order} price={price} yours={waitingOnYou} /> : null}

        {order?.sentBackNote ? (
          <Panel title="Why it was sent back" mark="Sent back" tone="red">
            <Text className="mt-stack text-[14.5px] leading-[20px]">{order.sentBackNote}</Text>
          </Panel>
        ) : null}

        {order?.crewReview ? (
          <CrewHoursReview key={order.crewReview.submissionId} orderId={order.id} review={order.crewReview} onSaved={(saved) => setData(() => saved)} />
        ) : null}

        {order ? (
          <WorkPanel key={order.id} order={order} onSaved={(saved) => setData(() => saved)}>
            {work && !workDocked ? <WorkActions order={order} work={work} onSaved={(saved) => setData(() => saved)} /> : null}
          </WorkPanel>
        ) : null}
        {order ? <ProcurementPanels order={order} /> : null}
        {sheet ? <CompaniesPanel team={sheet.team} /> : null}
        {sheet ? <HistoryPanel history={sheet.history} /> : null}
        {order ? <OutsidePanel order={order} /> : null}

        {order ? (
          <View className="px-margin pt-pause">
            <Button variant="ghost" onPress={() => void WebBrowser.openBrowserAsync(order.url)}>
              Open this order on the website
            </Button>
            <Text variant="caption" className="mt-stack text-center">
              Private costs, pricing from crew hours, supplier pricing requests, not-to-exceed increases, withdrawing an order, inviting an outside company to price and photos are on the website for now.
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {order && workDocked && work ? (
        <View className="border-t-hairline border-border bg-card" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="px-margin pt-[14px]">
            <WorkActions docked order={order} work={work} onSaved={(saved) => setData(() => saved)} />
          </View>
        </View>
      ) : null}
      {order && hasActions ? (
        <View className="border-t-hairline border-border bg-card" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="gap-[10px] px-margin pt-[14px]">
            {step === "approving" ? (
              <View className="gap-item">
                <Text className="font-body-semibold">
                  {order.review.asksOwnerBilling
                    ? order.items.length > 1
                      ? `Approve every item still waiting, from ${sender}?`
                      : `Approve this order from ${sender}?`
                    : `Approve ${sender}'s work on this order?`}
                </Text>
                {order.review.asksOwnerBilling ? (
                  <View className="gap-item">
                    <View accessibilityRole="radiogroup" className="flex-row gap-stack">
                      <Choice label="Bill the owner" selected={billOwner} onPress={() => setBillOwner(true)} />
                      <Choice label="Don't bill the owner" selected={!billOwner} onPress={() => setBillOwner(false)} />
                    </View>
                    {billOwner ? (
                      <View className="gap-stack">
                        <Input
                          accessibilityLabel="Your markup percent"
                          placeholder="Your markup %, such as 15"
                          keyboardType="decimal-pad"
                          value={markup}
                          onChangeText={(text) => {
                            setMarkup(text);
                            setProblem(null);
                          }}
                          editable={!saving}
                        />
                        {markupValue !== null && order.amount != null ? (
                          <Text variant="caption">Owner price {formatMoney(priceWithMarkup(order.amount, markupValue))}</Text>
                        ) : null}
                      </View>
                    ) : (
                      <Input
                        accessibilityLabel="Reason the owner isn't billed"
                        placeholder="Reason (optional)"
                        value={notBilledReason}
                        onChangeText={setNotBilledReason}
                        editable={!saving}
                      />
                    )}
                  </View>
                ) : null}
              </View>
            ) : null}
            {step === "forwarding" ? (
              <Text className="font-body-semibold">
                Send this approved {order.kind.toLowerCase()} to {forwardTo} for their approval? It goes at your company's price for it.
              </Text>
            ) : null}
            {step === "sending" && order.send ? <Text className="font-body-semibold">{order.send.confirm}</Text> : null}
            {step === "recalling" && order.recall ? <Text className="font-body-semibold">{order.recall.confirm}</Text> : null}
            {step === "sendingBack" ? (
              <View className="gap-stack">
                <Text className="font-body-semibold">What does {sender} need to fix?</Text>
                <Input
                  accessibilityLabel="Reason"
                  placeholder="They will see this reason"
                  value={note}
                  onChangeText={(text) => {
                    setNote(text);
                    setProblem(null);
                  }}
                  multiline
                  autoFocus
                  editable={!saving}
                  className="min-h-[88px]"
                  style={{ textAlignVertical: "top" }}
                />
              </View>
            ) : null}
            {problem ? (
              <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                {problem}
              </Text>
            ) : null}
            {step === "idle" && order.review.canApprove && order.review.asksOwnerBilling && order.amount != null && order.fromCompany ? (
              <Text className="text-center text-[12.5px] leading-[17px] text-muted-foreground">
                Approving adds {formatMoney(order.amount)} to your agreement with {sender}
              </Text>
            ) : null}
            {step === "idle" ? (
              <View className="flex-row gap-[10px]">
                {order.review.canSendBack ? (
                  <Button variant="outline" className={big} style={{ flex: 1 }} onPress={() => show("sendingBack")}>
                    {order.review.sendBackLabel}
                  </Button>
                ) : null}
                {order.review.canApprove ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => show("approving")}
                    className="min-h-[54px] flex-row items-center justify-center gap-stack rounded-[14px] bg-accent px-item active:opacity-80"
                    style={{ flex: 1.6 }}
                  >
                    <SymbolView {...symbolProps("checkmark")} size={20} tintColor={colors.accentForeground} style={{ width: 20, height: 20 }} />
                    <Text className="font-body-semibold text-[16px] leading-[20px] text-accent-foreground">
                      {order.review.approveLabel === "Approve" && order.amount != null ? `Approve ${formatMoney(order.amount)}` : order.review.approveLabel}
                    </Text>
                  </Pressable>
                ) : null}
                {canRecall && order.recall ? (
                  <Button variant="outline" className={cn(big, "flex-1")} onPress={() => show("recalling")}>
                    {order.recall.label}
                  </Button>
                ) : null}
                {canForward && order.forward ? (
                  <Button variant="default" className={cn(big, "flex-1")} onPress={() => show("forwarding")}>
                    {order.forward.label}
                  </Button>
                ) : null}
                {canSend && order.send ? (
                  <Button variant="default" className={cn(big, "flex-1")} onPress={() => show("sending")}>
                    {order.send.label}
                  </Button>
                ) : null}
              </View>
            ) : (
              <View className="flex-row items-center gap-stack">
                <Button variant="ghost" className="min-w-[96px]" disabled={saving} onPress={() => show("idle")}>
                  Cancel
                </Button>
                {saving ? (
                  <View accessibilityLabel="Saving" className="min-h-[44px] flex-1 items-center justify-center">
                    <ActivityIndicator color={colors.mutedForeground} />
                  </View>
                ) : step === "approving" ? (
                  <Button variant="accent" className="flex-1" onPress={() => void approve()}>
                    Confirm approval
                  </Button>
                ) : step === "forwarding" ? (
                  <Button variant="default" className="flex-1" onPress={() => void forward()}>
                    Send for approval
                  </Button>
                ) : step === "sending" ? (
                  <Button variant="default" className="flex-1" onPress={() => void send()}>
                    {order.send?.kind === "submit" ? "Send for approval" : "Send"}
                  </Button>
                ) : step === "recalling" ? (
                  <Button variant="default" className="flex-1" onPress={() => void recall()}>
                    Recall
                  </Button>
                ) : (
                  <Button variant="default" className="flex-1" onPress={() => void sendBack()}>
                    {order.review.sendBackLabel}
                  </Button>
                )}
              </View>
            )}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
