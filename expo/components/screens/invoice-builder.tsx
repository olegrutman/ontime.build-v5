import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { Choice } from "@/components/choice";
import { ActionBar, Group, OptionCard, StepBar, StepIntro } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed, RowSeparator } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getInvoiceBuilder, previewInvoice, saveInvoice, type PreviewInvoiceOutput } from "@/lib/api.gen";
import { success, tick } from "@/lib/haptics";
import {
  type BuilderOrder,
  type InvoiceDraft,
  allTicked,
  dayText,
  draftFromBuilder,
  markInvoicesStale,
  orderPercent,
  parseDay,
  percentOf,
  periodPicks,
  retainageOf,
  reviewTotals,
  saveInput,
  saveProblem,
  selectionInput,
  toggleAll,
  toggleItem,
  toggleOrder,
} from "@/lib/invoice-create";
import { dayLabel } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { formatMoney } from "@/lib/order-review";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const mono = { fontVariant: ["tabular-nums" as const] };
const TYPE: Record<string, string> = { labor: "Labor", material: "Material", equipment: "Equipment", progress: "Progress" };

/** The website's invoice-from-orders dialog: tick the orders and what to bill on each, then review the lines, period and retainage. */
export function InvoiceBuilderScreen({ projectId, editId }: { projectId: string; editId?: string }) {
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const fetcher = useCallback(() => getInvoiceBuilder({ id: projectId, ...(editId ? { edit: editId } : {}) }), [projectId, editId]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load the billable orders. Check your connection.", "This project isn't available to your account.");
  const builder = load.state === "ready" ? load.data : null;

  const [typed, setTyped] = useState<InvoiceDraft | null>(null);
  const draft = typed ?? (builder ? draftFromBuilder(builder) : null);
  const [preview, setPreview] = useState<PreviewInvoiceOutput | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [startText, setStartText] = useState<string | null>(null);
  const [endText, setEndText] = useState<string | null>(null);

  const edit = (change: Partial<InvoiceDraft> | ((current: InvoiceDraft) => InvoiceDraft)) => {
    if (!builder) return;
    setProblem(null);
    setTyped((current) => {
      const base = current ?? draftFromBuilder(builder);
      return typeof change === "function" ? change(base) : { ...base, ...change };
    });
  };

  const review = async () => {
    if (!builder || !draft || busy) return;
    if (draft.orderIds.length === 0) return setProblem(`Choose at least one ${builder.orderWord} to bill.`);
    setBusy(true);
    setProblem(null);
    try {
      setPreview(await previewInvoice(selectionInput(builder, draft)));
    } catch (error) {
      setProblem(decisionFailure(error, "The invoice lines couldn't be worked out. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!builder || !draft || !preview || busy) return;
    const wrong = saveProblem(builder, draft, preview.lines.length);
    if (wrong) return setProblem(wrong);
    setBusy(true);
    setProblem(null);
    try {
      const saved = await saveInvoice(saveInput(builder, draft));
      markInvoicesStale();
      success();
      toast.show({ message: saved.message, symbol: "checkmark" });
      if (builder.edit) router.back();
      else router.replace({ pathname: "/invoice/[id]", params: { id: saved.id } });
    } catch (error) {
      setProblem(decisionFailure(error, "The invoice wasn't saved. Check your connection and try again."));
      setBusy(false);
    }
  };

  const setDay = (which: "periodStart" | "periodEnd", text: string) => {
    (which === "periodStart" ? setStartText : setEndText)(text);
    edit({ [which]: parseDay(text) });
  };

  const usable = !!builder && !!draft && !builder.blocker;
  const orderWords = builder ? `${builder.orderWord}s` : "orders";
  const totals = preview && draft ? reviewTotals(preview.subtotal, retainageOf(draft.retainage)) : null;

  const orderCard = (order: BuilderOrder, current: InvoiceDraft) => {
    const selected = current.orderIds.includes(order.id);
    return (
      <View key={order.id} className="gap-stack">
        <OptionCard
          many
          title={order.title}
          detail={[order.number !== order.title ? order.number : null, order.reason, order.location, order.pricing, order.progress].filter(Boolean).join(" · ")}
          tag={order.completedItems ? "Completed items available" : null}
          selected={selected}
          onPress={() => {
            tick();
            edit((draftNow) => toggleOrder(draftNow, order.id));
          }}
        />
        {order.balance ? (
          <Text variant="caption" className="px-inset font-mono" style={mono}>
            {order.balance}
          </Text>
        ) : null}
        {selected && order.method !== "percent" && (order.items.length > 0 || order.extrasKey) ? (
          <View className="gap-stack rounded-card bg-card p-inset">
            <View className="flex-row items-center gap-item">
              <Text variant="caption" className="flex-1 font-body-semibold uppercase tracking-wide">
                Items to bill
              </Text>
              <Button variant="ghost" accessibilityLabel={`${allTicked(current, order) ? "Clear all" : "Select all"} items of ${order.title}`} onPress={() => edit((draftNow) => toggleAll(draftNow, order))}>
                {allTicked(current, order) ? "Clear all" : "Select all"}
              </Button>
            </View>
            {order.items.map((item) => {
              const on = current.selectedItems.includes(item.id);
              const byPercent = order.method === "items";
              return (
                <View key={item.id} className="gap-stack">
                  <OptionCard
                    many
                    title={item.name}
                    detail={byPercent ? `${formatMoney(item.left)} left of ${formatMoney(item.value)}` : null}
                    selected={on}
                    onPress={() => edit((draftNow) => toggleItem(draftNow, item.id))}
                  />
                  {on && byPercent ? (
                    <View className="gap-stack pl-inset">
                      <View className="flex-row items-center gap-item">
                        <Text className="flex-1">Bill this period (%)</Text>
                        <Input
                          className="w-[96px] bg-background text-right"
                          accessibilityLabel={`Percent to bill for ${item.name}`}
                          keyboardType="decimal-pad"
                          placeholder="0"
                          value={current.itemPct[item.id] ?? ""}
                          onChangeText={(value) => edit((draftNow) => ({ ...draftNow, itemPct: { ...draftNow.itemPct, [item.id]: value } }))}
                          onBlur={() => edit((draftNow) => ({ ...draftNow, itemPct: { ...draftNow.itemPct, [item.id]: String(percentOf(draftNow.itemPct[item.id], item.maxPct) || "") } }))}
                        />
                      </View>
                      <Text variant="caption">{`Up to ${item.maxPct}% is left on this item.`}</Text>
                      <Input
                        className="bg-background"
                        style={{ minHeight: 64, textAlignVertical: "top" }}
                        multiline
                        maxLength={500}
                        accessibilityLabel={`What was done on ${item.name} (optional)`}
                        placeholder="What was done this period (optional)"
                        value={current.itemNote[item.id] ?? ""}
                        onChangeText={(value) => edit((draftNow) => ({ ...draftNow, itemNote: { ...draftNow.itemNote, [item.id]: value } }))}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
            {order.extrasKey ? (
              <OptionCard
                many
                title="Materials & equipment"
                selected={current.selectedItems.includes(order.extrasKey)}
                onPress={() => edit((draftNow) => toggleItem(draftNow, order.extrasKey ?? ""))}
              />
            ) : null}
          </View>
        ) : null}
        {selected && order.percent ? (
          <View className="gap-stack rounded-card bg-card p-inset">
            <View className="flex-row items-center gap-item">
              <Text className="flex-1">Bill this period (%)</Text>
              <Input
                className="w-[96px] bg-background text-right"
                accessibilityLabel={`Percent to bill for ${order.title}`}
                keyboardType="decimal-pad"
                value={current.percentById[order.id] ?? String(orderPercent(current, order))}
                onChangeText={(value) => edit((draftNow) => ({ ...draftNow, percentById: { ...draftNow.percentById, [order.id]: value } }))}
              />
            </View>
            <Text variant="caption">{`Of ${formatMoney(order.percent.value)}; up to ${order.percent.maxPct}% is left.`}</Text>
            <Input
              className="bg-background"
              style={{ minHeight: 64, textAlignVertical: "top" }}
              multiline
              maxLength={500}
              accessibilityLabel="What was done (optional)"
              placeholder="What was done this period (optional)"
              value={current.workNoteById[order.id] ?? ""}
              onChangeText={(value) => edit((draftNow) => ({ ...draftNow, workNoteById: { ...draftNow.workNoteById, [order.id]: value } }))}
            />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "Invoices",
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
        {usable ? (
          <View className="pb-group">
            <StepBar step={preview ? 2 : 1} total={2} />
          </View>
        ) : null}
        <StepIntro
          {...(builder ? { eyebrow: builder.edit ? `${builder.projectName} · Invoice ${builder.edit.number}` : builder.projectName } : {})}
          title={preview ? "Review invoice lines" : builder?.edit ? "Edit invoice" : `Select ${orderWords}`}
          {...(usable && !preview ? { detail: `Select ${orderWords} available for billing. Crew hours appear here after subcontractor approval.` } : {})}
        />
        {load.state === "loading" ? <ListSkeleton label="Loading the billable orders" /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        {builder?.blocker ? <Text className="pt-group">{builder.blocker}</Text> : null}

        {usable && builder && draft && !preview ? (
          <View>
            <Group title="Invoice mode">
              <View accessibilityRole="radiogroup" accessibilityLabel="Invoice mode" className="gap-stack">
                <OptionCard title={builder.orderWord === "work order" ? "Per-WO detail" : "Per-CO detail"} detail="One line per labor / material / equipment row." selected={draft.mode === "per_co"} onPress={() => edit({ mode: "per_co" })} />
                <OptionCard title="Aggregate" detail="One line per order and cost type." selected={draft.mode === "aggregate"} onPress={() => edit({ mode: "aggregate" })} />
              </View>
            </Group>
            <Group title={builder.orderWord === "work order" ? "Work orders" : "Change orders"}>
              {builder.orders.length === 0 ? <Text className="text-muted-foreground">{`No ${orderWords} with billable items available.`}</Text> : null}
              {builder.orders.map((order) => orderCard(order, draft))}
            </Group>
          </View>
        ) : null}

        {usable && builder && draft && preview && totals ? (
          <View>
            {builder.contractNote ? (
              <Group title="Contract to bill on">
                <Text className="text-destructive">{builder.contractNote}</Text>
                <View accessibilityRole="radiogroup" accessibilityLabel="Contract to bill on" className="gap-stack">
                  {builder.contracts.map((contract) => (
                    <OptionCard key={contract.id} title={contract.label} selected={draft.contractId === contract.id} onPress={() => edit({ contractId: contract.id })} />
                  ))}
                </View>
              </Group>
            ) : null}

            <Group title={preview.lines.length === 1 ? "1 line" : `${preview.lines.length} lines`}>
              {preview.lines.length === 0 ? <Text className="text-muted-foreground">No billable items found in selected change orders.</Text> : null}
              <View className="rounded-card bg-card">
                {preview.lines.map((line, index) => (
                  <View key={index}>
                    {index > 0 ? <RowSeparator /> : null}
                    <View className="flex-row items-start gap-item p-inset">
                      <View className="flex-1 gap-inline">
                        <Text className="font-body-semibold">{line.description}</Text>
                        {line.workDone ? <Text className="text-[15px] leading-[20px]">{`Work done: ${line.workDone}`}</Text> : null}
                        <Text variant="caption">{TYPE[line.type] ?? line.type}</Text>
                      </View>
                      <Text className="font-mono text-[15px] leading-[22px]" style={mono}>
                        {formatMoney(line.amount)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </Group>

            {preview.lines.length > 0 ? (
              <>
                <Group title="Billing period" note={draft.periodStart && draft.periodEnd ? `${dayLabel(draft.periodStart)} to ${dayLabel(draft.periodEnd)}` : "Required. Pick one or type the dates."}>
                  <View className="flex-row flex-wrap gap-stack">
                    {periodPicks(draft).map((pick) => (
                      <View key={pick.label} className="min-w-[46%] flex-1">
                        <Choice
                          label={pick.label}
                          selected={draft.periodStart === pick.start && draft.periodEnd === pick.end}
                          onPress={() => {
                            setStartText(null);
                            setEndText(null);
                            edit({ periodStart: pick.start, periodEnd: pick.end });
                          }}
                        />
                      </View>
                    ))}
                  </View>
                  <View className="flex-row gap-stack">
                    <View className="flex-1 gap-inline">
                      <Text variant="caption" className="font-body-medium">
                        Period start
                      </Text>
                      <Input className="bg-card" accessibilityLabel="Period start" placeholder="Month/day/year" keyboardType="numbers-and-punctuation" value={startText ?? dayText(draft.periodStart)} onChangeText={(value) => setDay("periodStart", value)} />
                    </View>
                    <View className="flex-1 gap-inline">
                      <Text variant="caption" className="font-body-medium">
                        Period end
                      </Text>
                      <Input className="bg-card" accessibilityLabel="Period end" placeholder="Month/day/year" keyboardType="numbers-and-punctuation" value={endText ?? dayText(draft.periodEnd)} onChangeText={(value) => setDay("periodEnd", value)} />
                    </View>
                  </View>
                </Group>

                <Group title="Retainage">
                  <View className="flex-row items-center gap-item">
                    <Text className="flex-1">Retainage %</Text>
                    <Input className="w-[96px] bg-card text-right" accessibilityLabel="Retainage %" keyboardType="decimal-pad" placeholder="0" value={draft.retainage} onChangeText={(retainage) => edit({ retainage })} />
                  </View>
                </Group>

                <View className="mt-group gap-inline rounded-card bg-brand p-inset">
                  <View className="flex-row justify-between">
                    <Text className="text-brand-foreground/60">Subtotal</Text>
                    <Text className="font-mono text-brand-foreground" style={mono}>
                      {formatMoney(totals.subtotal)}
                    </Text>
                  </View>
                  {totals.retainage > 0 ? (
                    <View className="flex-row justify-between">
                      <Text className="text-brand-foreground/60">{`Retainage (${retainageOf(draft.retainage)}%)`}</Text>
                      <Text className="font-mono text-brand-foreground" style={mono}>
                        {`-${formatMoney(totals.retainage)}`}
                      </Text>
                    </View>
                  ) : null}
                  <Text className="pt-stack font-body-semibold text-[13px] uppercase leading-[18px] tracking-wide text-accent">Total</Text>
                  <Text className="font-mono text-[34px] leading-[42px] text-brand-foreground" style={mono} numberOfLines={1} adjustsFontSizeToFit>
                    {formatMoney(totals.total)}
                  </Text>
                </View>
              </>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      {usable && draft ? (
        <ActionBar problem={problem} saving={busy}>
          {preview ? (
            <>
              <Button
                variant="ghost"
                className="min-w-[96px]"
                onPress={() => {
                  setProblem(null);
                  setPreview(null);
                }}
              >
                Back
              </Button>
              <Button variant="accent" className="flex-1" onPress={() => void save()}>
                {builder?.edit ? "Save changes" : "Create invoice"}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" className="min-w-[96px]" onPress={() => router.back()}>
                Cancel
              </Button>
              <Button variant="accent" className="flex-1" onPress={() => void review()}>
                {`Review (${draft.orderIds.length})`}
              </Button>
            </>
          )}
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
