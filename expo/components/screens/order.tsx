import { Stack, useFocusEffect, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { SymbolView } from "expo-symbols";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Choice } from "@/components/choice";
import { CrewHoursReview } from "@/components/crew-hours-review";
import { ItemPricing, ProcurementList, WorkActions } from "@/components/order-pricing";
import { Pill } from "@/components/pill";
import { StepRail } from "@/components/tracks";
import { LoadFailed, RowSeparator, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { approveOrder, forwardOrder, getOrder, recallOrder, sendBackOrder, sendOrder, type GetOrderOutput } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { orderCostLines } from "@/lib/drawn-list";
import { readable } from "@/lib/layout";
import { dayLabel } from "@/lib/invoice-review";
import { decisionFailure } from "@/lib/order-failure";
import { rememberOrder, takeOrder } from "@/lib/order-pricing";
import { formatMoney, parseMarkup, priceWithMarkup } from "@/lib/order-review";
import { historyWhen, hoursLabel } from "@/lib/orders-view";
import { symbolProps } from "@/lib/symbols";
import { PRICE_STEPS, priceMarks, WORK_STEPS, workMarks, workStep } from "@/lib/two-tracks";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

type Order = GetOrderOutput;

const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
// The big figure drops the cents only when there are none to drop.
const wholeMoney = (amount: number) => (Number.isInteger(amount) ? whole.format(amount) : formatMoney(amount));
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

function Facts({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <View>
      {rows.map((fact, index) => (
        <View key={fact.label}>
          {index > 0 ? <RowSeparator /> : null}
          <View className="min-h-[44px] flex-row items-start gap-item px-margin py-item">
            <Text className="w-[120px] text-muted-foreground">{fact.label}</Text>
            <Text className="flex-1 text-right font-body-semibold">{fact.value}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const panelTitle = "font-heading text-[18px] uppercase leading-[22px] tracking-wide";

/** The price track: where the price stands over Drafted, Submitted, Priced, Approved, the figure itself, and Labor, Materials and Equipment with one total each. Amber only when it waits on this company. */
function PricePanel({ order, price, yours }: { order: Order; price: { label: string; amount: number } | null; yours: boolean }) {
  const sheet = order.sheet ?? null;
  const lines = orderCostLines(order);
  const trail = order.trail ?? null;
  const approved = !!trail && trail.tone === "approved" && !trail.closed;
  if (!price && !trail && lines.length === 0) return null;
  return (
    <View className={cn("mx-margin mt-margin rounded-card bg-card p-inset", yours ? "border-2 border-accent" : "border border-border")}>
      <View className="flex-row items-center justify-between gap-item">
        <Text accessibilityRole="header" className={panelTitle}>
          The price
        </Text>
        {trail ? <Pill tone={yours ? "amber" : approved ? "green" : trail.tone === "rejected" ? "red" : "neutral"}>{yours ? "Your turn" : trail.label}</Pill> : null}
      </View>
      {trail ? <StepRail names={PRICE_STEPS} marks={priceMarks(trail, yours)} label={`Price: ${trail.label}`} /> : null}
      {price ? (
        <View className="mt-[14px]">
          <Text className="font-mono text-[34px] leading-[42px]" style={{ fontVariant: ["tabular-nums"] }} numberOfLines={1} adjustsFontSizeToFit>
            {wholeMoney(price.amount)}
          </Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground">
            {[yours && order.review.canApprove ? "Price to approve" : price.label, order.pricing, sheet?.maximum != null ? `maximum ${formatMoney(sheet.maximum)}` : null].filter(Boolean).join(" · ")}
          </Text>
          {sheet?.cost != null ? (
            <Text className="mt-[2px] font-mono text-[13px] leading-[18px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
              Your cost {formatMoney(sheet.cost)}
            </Text>
          ) : null}
          {sheet?.billing ? <Text className="mt-[2px] text-[13px] leading-[18px] text-muted-foreground">{sheet.billing}</Text> : null}
        </View>
      ) : null}
      {lines.length > 0 ? (
        <View className="mt-item flex-row gap-item border-t-hairline border-border pt-[10px]">
          {lines.map((line) => (
            <View key={line.key} className="flex-1" accessible accessibilityLabel={[line.title, line.amount == null ? "no figure" : formatMoney(line.amount)].join(", ")}>
              <Text className="font-body-semibold text-[10px] uppercase leading-[14px] tracking-wider text-muted-foreground" numberOfLines={1}>
                {line.title}
              </Text>
              <Text className="font-mono text-[13.5px] leading-[19px]" style={{ fontVariant: ["tabular-nums"] }} numberOfLines={1} adjustsFontSizeToFit>
                {line.amount == null ? "—" : wholeMoney(line.amount)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** The work track: Not started, In progress, Completed, with each item ticked as it is finished. Kept apart from the price so an approved price is never read as finished work. */
function WorkPanel({ order }: { order: Order }) {
  const colors = useThemeColors();
  const sheet = order.sheet ?? null;
  if (!sheet) return null;
  const items = order.items.filter((item) => item.decision !== "Rejected");
  const step = workStep(sheet.work);
  const dates = [
    sheet.work.startedOn ? `Started ${dayLabel(sheet.work.startedOn)}` : null,
    sheet.work.completedOn ? `Completed ${dayLabel(sheet.work.completedOn)}` : sheet.work.finishBy ? `Expected finish ${dayLabel(sheet.work.finishBy)}` : null,
  ].filter(Boolean);
  return (
    <View className="mx-margin mt-item rounded-card border border-border bg-card p-inset">
      <View className="flex-row items-center justify-between gap-item">
        <Text accessibilityRole="header" className={panelTitle}>
          The work
        </Text>
        <Pill tone={step === 2 ? "green" : "neutral"}>{step !== 2 && items.length > 1 ? `${sheet.itemsCompleted} of ${items.length} done` : sheet.work.label}</Pill>
      </View>
      <StepRail names={WORK_STEPS} marks={workMarks(sheet.work)} label={`Work: ${sheet.work.label}`} />
      {items.length > 0 ? (
        <View className="mt-item">
          {items.map((item) => (
            <View
              key={item.id}
              accessible
              accessibilityLabel={`${item.name}, ${item.completedOn ? `completed ${dayLabel(item.completedOn)}` : "not completed"}`}
              className="min-h-[40px] flex-row items-center gap-item border-t-hairline border-border py-[9px]"
            >
              <View className={cn("h-[20px] w-[20px] items-center justify-center rounded-[6px] border-2", item.completedOn ? "border-emerald-600 bg-emerald-600 dark:border-emerald-400 dark:bg-emerald-400" : "border-border")}>
                {item.completedOn ? <SymbolView {...symbolProps("checkmark")} size={11} tintColor={colors.background} style={{ width: 11, height: 11 }} /> : null}
              </View>
              <Text className="flex-1 text-[14.5px] leading-[20px]" numberOfLines={2}>
                {item.name}
              </Text>
              <Text className="text-[12.5px] leading-[17px] text-muted-foreground">
                {item.completedOn ? (dayLabel(item.completedOn) ?? "") : item.hours != null && item.hours > 0 ? hoursLabel(item.hours) : ""}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {dates.length > 0 ? <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{dates.join(" · ")}</Text> : null}
    </View>
  );
}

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

  const facts = order
    ? [
        { label: "Status", value: STATUS[order.status] ?? "Other" },
        ...(order.pricing ? [{ label: "Pricing", value: order.pricing }] : []),
        ...(order.reason ? [{ label: "Reason", value: order.reason }] : []),
        ...(order.location ? [{ label: "Where", value: order.location }] : []),
        ...(order.toCompany ? [{ label: "Sent to", value: order.toCompany }] : []),
        ...(order.sheet?.maximum != null ? [{ label: "Maximum", value: formatMoney(order.sheet.maximum) }] : []),
        ...(order.createdAt ? [{ label: "Created", value: dayLabel(order.createdAt) ?? "" }] : []),
      ]
    : [];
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
        contentContainerStyle={[readable, { paddingTop: insets.top + space.stack, paddingBottom: (hasActions ? 0 : insets.bottom) + space.group }]}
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
                  {[order.location ?? order.projectName, order.fromCompany ? `from ${order.fromCompany}` : null].filter(Boolean).join(" · ")}
                </Text>
              </View>
              {order.review.note ? <Text className="mt-inset">{order.review.note}</Text> : null}
              {order.forward?.note ? <Text className="mt-inset">{order.forward.note}</Text> : null}
              {order.send?.note ? <Text className="mt-inset">{order.send.note}</Text> : null}
            </View>
          ) : null}
        </View>

        {order ? <PricePanel order={order} price={price} yours={waitingOnYou} /> : null}
        {order ? <WorkPanel order={order} /> : null}
        {order?.priceEntry && order.sheet ? <WorkActions order={order} work={order.priceEntry.work} onSaved={(saved) => setData(() => saved)} /> : null}

        {order?.crewReview ? (
          <CrewHoursReview key={order.crewReview.submissionId} orderId={order.id} review={order.crewReview} onSaved={(saved) => setData(() => saved)} />
        ) : null}

        {order?.sentBackNote ? (
          <View>
            <SectionTitle>Why it was sent back</SectionTitle>
            <Text className="px-margin">{order.sentBackNote}</Text>
          </View>
        ) : null}

        {order ? (
          <View>
            <SectionTitle>About</SectionTitle>
            <Facts rows={facts} />
          </View>
        ) : null}

        {order?.reasonNote ? (
          <View>
            <SectionTitle>Clarifications</SectionTitle>
            <Text className="px-margin">{order.reasonNote}</Text>
          </View>
        ) : null}

        {order && order.items.length > 0 ? (
          <View>
            <SectionTitle>{order.items.length === 1 ? "Work" : `Work (${order.items.length} items)`}</SectionTitle>
            {order.items.map((item, index) => {
              const priced = order.priceEntry?.items.find((row) => row.id === item.id);
              return (
              <View key={item.id}>
                {index > 0 ? <RowSeparator /> : null}
                <View className="px-margin py-item">
                  <Text className="font-body-semibold">{item.name}</Text>
                  {item.description && item.description !== item.name ? (
                    <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{item.description}</Text>
                  ) : null}
                  {item.location ? <Text variant="caption" className="mt-inline">{item.location}</Text> : null}
                  {item.decision || item.review ? (
                    <Text variant="caption" className="mt-inline font-body-semibold text-foreground">
                      {item.decision ? (item.rejectionReason ? `${item.decision}: ${item.rejectionReason}` : item.decision) : item.review}
                    </Text>
                  ) : null}
                  {item.amount != null ? (
                    <View className="mt-stack flex-row items-baseline gap-item">
                      <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">
                        {item.hours != null ? `Labor · ${hoursLabel(item.hours)}` : "Labor"}
                      </Text>
                      <Text className="font-mono text-[15px] leading-[20px]" style={{ fontVariant: ["tabular-nums"] }}>
                        {formatMoney(item.amount)}
                      </Text>
                    </View>
                  ) : null}
                  {item.completedOn ? (
                    <Text variant="caption" className="mt-inline text-emerald-700 dark:text-emerald-300">
                      Completed {dayLabel(item.completedOn)}
                    </Text>
                  ) : null}
                  {priced ? <ItemPricing order={order} itemId={item.id} itemName={item.name} priced={priced} onSaved={(saved) => setData(() => saved)} /> : null}
                </View>
              </View>
              );
            })}
            {order.addItems ? (
              <View className="px-margin pt-item">
                <Button
                  variant="tinted"
                  onPress={() => router.push({ pathname: "/order-builder/[projectId]", params: { projectId: order.projectId, orderId: order.id } })}
                >
                  {order.addItems}
                </Button>
              </View>
            ) : null}
          </View>
        ) : null}
        {order && order.items.length === 0 && order.addItems ? (
          <View>
            <SectionTitle>Work</SectionTitle>
            <View className="gap-item px-margin">
              <Text className="text-muted-foreground">No scope items yet. Add the first one to price and send this order.</Text>
              <Button
                variant="tinted"
                onPress={() => router.push({ pathname: "/order-builder/[projectId]", params: { projectId: order.projectId, orderId: order.id } })}
              >
                {order.addItems}
              </Button>
            </View>
          </View>
        ) : null}

        {sheet ? (
          <View>
            <SectionTitle>{`Materials · ${sheet.materialsBy}`}</SectionTitle>
            <ProcurementList
              empty="No materials recorded."
              rows={
                order?.priceEntry
                  ? order.priceEntry.materials.rows.map((row) => ({
                      id: row.id,
                      title: row.description,
                      detail: [`${row.quantity.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${row.unit}`.trim(), row.unitCost != null ? `${formatMoney(row.unitCost)} each` : row.canEdit ? "Not priced" : null, row.markupPercent ? `${row.markupPercent}% markup` : null]
                        .filter(Boolean)
                        .join(" · "),
                      amount: row.amount,
                      canEdit: row.canEdit,
                    }))
                  : sheet.materials.map((row) => ({ id: row.id, title: row.description, detail: row.quantity, amount: null, canEdit: false }))
              }
              note={order?.priceEntry?.materials.note ?? null}
              addLabel={order?.priceEntry?.materials.canAdd ? "Add material" : null}
              onAdd={() => order && router.push({ pathname: "/order-material/[id]", params: { id: order.id } })}
              onEdit={(row) => order && router.push({ pathname: "/order-material/[id]", params: { id: order.id, row } })}
            />
            <SectionTitle>{`Equipment · ${sheet.equipmentBy}`}</SectionTitle>
            <ProcurementList
              empty="No equipment recorded."
              rows={
                order?.priceEntry
                  ? order.priceEntry.equipment.rows.map((row) => ({
                      id: row.id,
                      title: row.description,
                      detail: [row.duration, row.markupPercent ? `${row.markupPercent}% markup` : null].filter(Boolean).join(" · ") || null,
                      amount: row.amount,
                      canEdit: row.canEdit || row.canRemove === true,
                    }))
                  : sheet.equipment.map((row) => ({ id: row.id, title: row.description, detail: row.note, amount: null, canEdit: false }))
              }
              note={order?.priceEntry?.equipment.note ?? null}
              addLabel={order?.priceEntry?.equipment.canAdd ? "Add equipment" : null}
              onAdd={() => order && router.push({ pathname: "/order-equipment/[id]", params: { id: order.id } })}
              onEdit={(row) => order && router.push({ pathname: "/order-equipment/[id]", params: { id: order.id, row } })}
            />
            {sheet.team.length > 0 ? <SectionTitle>Team</SectionTitle> : null}
            {sheet.team.map((member, index) => (
              <View key={member.id}>
                {index > 0 ? <RowSeparator /> : null}
                <View className="min-h-[56px] flex-row items-center gap-item px-margin py-item">
                  <View className="flex-1">
                    <Text className="font-body-semibold">{member.name}</Text>
                    <Text variant="caption">{member.role}</Text>
                  </View>
                  <Text variant="caption">{member.status}</Text>
                </View>
              </View>
            ))}
            {sheet.history.length > 0 ? <SectionTitle>{`Activity (${sheet.history.length})`}</SectionTitle> : null}
            {sheet.history.map((entry, index) => (
              <View key={entry.id}>
                {index > 0 ? <RowSeparator /> : null}
                <View className="px-margin py-item">
                  <Text className="text-[15px] leading-[20px]">
                    <Text className="font-body-semibold text-[15px] leading-[20px]">{entry.by}</Text>
                    {` ${entry.text}`}
                    {entry.amount != null ? ` — ${formatMoney(entry.amount)}` : ""}
                  </Text>
                  {entry.detail ? (
                    <Text variant="caption" numberOfLines={2}>
                      {entry.detail}
                    </Text>
                  ) : null}
                  <Text variant="caption">{historyWhen(entry.at)}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {order?.outside ? (
          <View>
            <SectionTitle>{order.outside.summary}</SectionTitle>
            {order.outside.rows.map((row, index) => (
              <View key={row.type}>
                {index > 0 ? <RowSeparator /> : null}
                <View className="gap-stack px-margin py-item">
                  <View className="flex-row items-start gap-item">
                    <View className="flex-1">
                      <Text className="font-body-semibold">{row.label}</Text>
                      <Text variant="caption">{row.detail}</Text>
                      {row.rejectionNote ? <Text className="text-[15px] leading-[20px] text-destructive">{row.rejectionNote}</Text> : null}
                    </View>
                    <Text variant="caption" className="font-body-semibold uppercase text-foreground">
                      {row.status}
                    </Text>
                  </View>
                  <View className="flex-row gap-stack">
                    {row.link ? (
                      <Button
                        variant="ghost"
                        className="flex-1"
                        accessibilityLabel={`Share the signing link for ${row.label.toLowerCase()}`}
                        onPress={() => {
                          const link = row.link;
                          if (link) void Share.share({ message: link }).catch(() => toast.show({ message: "The link couldn't be shared from here.", symbol: "exclamationmark.triangle" }));
                        }}
                      >
                        Share link
                      </Button>
                    ) : null}
                    <Button
                      variant="tinted"
                      className="flex-1"
                      accessibilityLabel={`${row.sendLabel} for ${row.label.toLowerCase()}`}
                      onPress={() => router.push({ pathname: "/order-approval/[id]", params: { id: order.id, type: row.type } })}
                    >
                      {row.sendLabel}
                    </Button>
                  </View>
                </View>
              </View>
            ))}
            <Text variant="caption" className="px-margin">
              For someone who isn't on Ontime. They sign from a secure link; no account needed.
            </Text>
          </View>
        ) : null}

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
                Approving adds {wholeMoney(order.amount)} to your agreement with {sender}
              </Text>
            ) : null}
            {step === "idle" ? (
              <View className="flex-row gap-[10px]">
                {order.review.canSendBack ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => show("sendingBack")}
                    className="min-h-[54px] items-center justify-center rounded-[14px] bg-secondary px-item active:opacity-70"
                    style={{ flex: 1 }}
                  >
                    <Text className="text-center font-body-semibold text-[16px] leading-[20px]">{order.review.sendBackLabel}</Text>
                  </Pressable>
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
                      {order.review.approveLabel === "Approve" && order.amount != null ? `Approve ${wholeMoney(order.amount)}` : order.review.approveLabel}
                    </Text>
                  </Pressable>
                ) : null}
                {canForward && order.forward ? (
                  <Button variant="accent" className="flex-1" onPress={() => show("forwarding")}>
                    {order.forward.label}
                  </Button>
                ) : null}
                {canRecall && order.recall ? (
                  <Button variant="tinted" className="flex-1" onPress={() => show("recalling")}>
                    {order.recall.label}
                  </Button>
                ) : null}
                {canSend && order.send ? (
                  <Button variant="accent" className="flex-1" onPress={() => show("sending")}>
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
                  <Button variant="accent" className="flex-1" onPress={() => void forward()}>
                    Send for approval
                  </Button>
                ) : step === "sending" ? (
                  <Button variant="accent" className="flex-1" onPress={() => void send()}>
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
