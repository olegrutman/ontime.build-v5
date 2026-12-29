import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { BillingPeriod } from "@/components/billing-period";
import { Choice } from "@/components/choice";
import { ActionBar, Group, OptionCard, StepIntro } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getScheduleInvoiceBuilder, saveBulkOrderInvoices, saveScheduleInvoice } from "@/lib/api.gen";
import { success, tick } from "@/lib/haptics";
import { markInvoicesStale, percentOf } from "@/lib/invoice-create";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { formatMoney } from "@/lib/order-review";
import {
  type BillDraft,
  type BillLine,
  type BillTarget,
  amountOf,
  billButton,
  billDraftFrom,
  billInput,
  billProblem,
  billTotals,
  bulkFigures,
  bulkInput,
  bulkProblem,
  lineBill,
  lineClosed,
  lineLeft,
  linePrevious,
  orderBill,
  pct1,
} from "@/lib/schedule";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const mono = { fontVariant: ["tabular-nums" as const] };
const flip = (list: string[], key: string) => (list.includes(key) ? list.filter((entry) => entry !== key) : [...list, key]);

/** The website's "Create Invoice from SOV" dialog: bill an agreement's schedule, one change order, or several change orders at once. */
export function ScheduleInvoiceScreen({ projectId, editId, startBulk = false }: { projectId: string; editId?: string; startBulk?: boolean }) {
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const fetcher = useCallback(() => getScheduleInvoiceBuilder({ id: projectId, ...(editId ? { edit: editId } : {}) }), [projectId, editId]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load what can be billed. Check your connection.", "This project isn't available to your account.");
  const builder = load.state === "ready" ? load.data : null;

  const [typed, setTyped] = useState<BillDraft | null>(null);
  const draft = typed ?? (builder ? billDraftFrom(builder, startBulk) : null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const edit = (change: Partial<BillDraft> | ((current: BillDraft) => BillDraft)) => {
    if (!builder) return;
    setProblem(null);
    setTyped((current) => {
      const base = current ?? billDraftFrom(builder, startBulk);
      return typeof change === "function" ? change(base) : { ...base, ...change };
    });
  };

  const usable = !!builder && !!draft && !builder.blocker;
  const target = builder && draft ? builder.targets.find((entry) => entry.key === draft.targetKey) : undefined;
  const bulk = draft?.mode === "bulk";
  const totals = draft ? billTotals(target, draft) : null;
  const bulkTotals = builder && draft ? bulkFigures(builder, draft) : null;

  const save = async () => {
    if (!builder || !draft || busy) return;
    const wrong = bulk ? bulkProblem(builder, draft) : billProblem(target, draft);
    if (wrong) return setProblem(wrong);
    setBusy(true);
    setProblem(null);
    try {
      if (bulk) {
        const saved = await saveBulkOrderInvoices(bulkInput(builder, draft));
        markInvoicesStale();
        success();
        toast.show({ message: saved.message, symbol: "checkmark" });
        if (saved.count === 1) router.replace({ pathname: "/invoice/[id]", params: { id: saved.firstId } });
        else router.back();
        return;
      }
      if (!target) return;
      const saved = await saveScheduleInvoice(billInput(builder, target, draft));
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

  const lineCard = (line: BillLine, current: BillDraft) => {
    const on = current.ticked.includes(line.id);
    const closed = lineClosed(line);
    const bill = lineBill(line, current);
    return (
      <View key={line.id} className="gap-stack">
        <OptionCard
          many
          title={line.name}
          detail={`${formatMoney(line.value)} · ${linePrevious(line, formatMoney)} · ${lineLeft(line, formatMoney)}`}
          tag={line.equipment ? "Equipment" : null}
          selected={on}
          disabled={closed}
          onPress={() => {
            tick();
            edit((now) => ({ ...now, ticked: flip(now.ticked, line.id) }));
          }}
        />
        {on && !closed ? (
          <View className="gap-stack pl-inset">
            {line.equipment ? (
              <View className="flex-row items-center gap-item">
                <Text className="flex-1">Amount to bill ($)</Text>
                <Input
                  className="w-[128px] bg-card text-right"
                  accessibilityLabel={`Amount to bill for ${line.name}`}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  value={current.amount[line.id] ?? ""}
                  onChangeText={(value) => edit((now) => ({ ...now, amount: { ...now.amount, [line.id]: value } }))}
                  onBlur={() => edit((now) => ({ ...now, amount: { ...now.amount, [line.id]: String(amountOf(now.amount[line.id], line.remainingAmount) || "") } }))}
                />
              </View>
            ) : (
              <View className="flex-row items-center gap-item">
                <Text className="flex-1">Bill this period (%)</Text>
                <Input
                  className="w-[96px] bg-card text-right"
                  accessibilityLabel={`Percent to bill for ${line.name}`}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  value={current.pct[line.id] ?? ""}
                  onChangeText={(value) => edit((now) => ({ ...now, pct: { ...now.pct, [line.id]: value } }))}
                  onBlur={() => edit((now) => ({ ...now, pct: { ...now.pct, [line.id]: String(percentOf(now.pct[line.id], line.maxPct) || "") } }))}
                />
              </View>
            )}
            <Text variant="caption" className="font-mono" style={mono}>
              {line.equipment
                ? `Up to ${formatMoney(line.remainingAmount)} remaining`
                : `Max available: ${pct1(line.maxPct)}${bill.pct > 0 ? ` · This bill: ${pct1(bill.pct)} (${formatMoney(bill.amount)}) · ${pct1(line.previousPct + bill.pct)} total` : ""}`}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  const orderCard = (chosen: BillTarget, current: BillDraft) => {
    const order = chosen.order;
    if (!order) return null;
    const bill = orderBill(order, current.orderPct);
    return (
      <Group title="Change Order to Bill" note={`Billing under ${order.under}`}>
        <View className="gap-stack rounded-card bg-card p-inset">
          <View className="flex-row items-start gap-item">
            <Text className="flex-1 font-body-semibold">{order.title}</Text>
            <Text className="font-mono text-[15px] leading-[22px]" style={mono}>
              {formatMoney(order.total)}
            </Text>
          </View>
          {order.scope ? (
            <Text variant="caption" numberOfLines={3}>
              {order.scope}
            </Text>
          ) : null}
          <Text variant="caption">{`Ref: ${order.ref}`}</Text>
          <Text variant="caption" className="font-mono" style={mono}>
            {`${order.billed > 0 ? `Previously billed: ${formatMoney(order.billed)} (${pct1(order.previousPct)})` : "Not yet billed"} · ${formatMoney(order.remaining)} remaining`}
          </Text>
          <View className="flex-row items-center gap-item">
            <Text className="flex-1">Bill this period (%)</Text>
            <Input
              className="w-[96px] bg-background text-right"
              accessibilityLabel={`Percent to bill for ${order.title}`}
              keyboardType="decimal-pad"
              value={current.orderPct ?? String(Math.round(order.maxPct * 100) / 100)}
              onChangeText={(orderPct) => edit({ orderPct })}
            />
          </View>
          <Text variant="caption" className="font-mono" style={mono}>
            {`Max available: ${pct1(order.maxPct)} · This bill: ${pct1(bill.pct)} (${formatMoney(bill.amount)})`}
          </Text>
        </View>
      </Group>
    );
  };

  const groups = builder ? [...new Set(builder.targets.map((entry) => entry.group))] : [];
  // Nothing more can be billed on these, so they are counted rather than listed.
  const closedIn = (group: string) => (builder?.targets ?? []).filter((entry) => entry.group === group && entry.disabled).length;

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
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}
      >
        <StepIntro
          {...(builder ? { eyebrow: builder.edit ? `${builder.projectName} · Invoice ${builder.edit.number}` : builder.projectName } : {})}
          title={builder?.edit ? "Revise & Resubmit Invoice" : bulk ? "Bill Change Orders" : "Create Invoice from SOV"}
          {...(usable
            ? {
                detail: builder?.edit
                  ? `Adjust SOV item percentages for ${builder.edit.number} and resubmit.`
                  : bulk
                    ? "Pick the approved change orders to bill, then choose one combined invoice or separate invoices."
                    : "Select SOV items, then enter work percentages or exact equipment amounts for this invoice.",
              }
            : {})}
        />
        {load.state === "loading" ? <ListSkeleton label="Loading what can be billed" /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        {builder?.blocker ? <Text className="pt-group">{builder.blocker}</Text> : null}
        {usable && builder?.note ? <Text className="pt-item text-destructive">{builder.note}</Text> : null}

        {usable && builder && draft && builder.bulk && !builder.edit ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="What to bill" className="flex-row gap-stack pt-group">
            <Choice label="One item" selected={!bulk} onPress={() => edit({ mode: "single" })} />
            <Choice label="Several change orders" selected={bulk} onPress={() => edit({ mode: "bulk" })} />
          </View>
        ) : null}

        {usable && builder && draft && !bulk ? (
          <View>
            {builder.edit ? (
              <Group title="Contract" note="Contract is locked for revision.">
                <Text className="font-body-semibold">{target?.label ?? ""}</Text>
              </Group>
            ) : (
              groups.map((group, index) => (
                <Group key={group} title={group} {...(index === 0 ? { note: "Pick the base contract to bill against its SOV, or pick an approved Change Order to bill it directly." } : {})}>
                  <View accessibilityRole="radiogroup" accessibilityLabel={group} className="gap-stack">
                    {builder.targets
                      .filter((entry) => entry.group === group && !entry.disabled)
                      .map((entry) => (
                        <OptionCard
                          key={entry.key}
                          title={entry.label}
                          selected={draft.targetKey === entry.key}
                          onPress={() => edit((now) => ({ ...now, targetKey: entry.key, ticked: [], pct: {}, amount: {}, orderPct: null }))}
                        />
                      ))}
                  </View>
                  {closedIn(group) > 0 ? <Text variant="caption">{closedIn(group) === 1 ? "1 fully billed change order isn't listed." : `${closedIn(group)} fully billed change orders aren't listed.`}</Text> : null}
                </Group>
              ))
            )}

            {target?.problem ? <Text className="pt-group text-amber-900 dark:text-amber-300">{target.problem}</Text> : null}
            {target && !target.problem && target.method === "amount" ? orderCard(target, draft) : null}
            {target && !target.problem && target.method === "lines" ? (
              <Group title="Select SOV Items to Bill" note={`Toggle items and set completion percentage for this billing period · ${target.lines.length} ${target.lines.length === 1 ? "item" : "items"}`}>
                {target.order ? <Text variant="caption">{`Billing under ${target.order.under}`}</Text> : null}
                {target.lines.map((line) => lineCard(line, draft))}
              </Group>
            ) : null}
          </View>
        ) : null}

        {usable && builder && draft && bulk && builder.bulk && bulkTotals ? (
          <View>
            <Group title="Approved change orders">
              {builder.bulk.orders.length === 0 ? <Text className="text-muted-foreground">All approved change orders are fully billed.</Text> : null}
              {builder.bulk.orders.length > 0 ? (
                <Button
                  variant="ghost"
                  onPress={() => edit((now) => ({ ...now, bulkIds: bulkTotals.orders === (builder.bulk?.orders.length ?? 0) ? [] : (builder.bulk?.orders.map((order) => order.id) ?? []) }))}
                >
                  {bulkTotals.orders === builder.bulk.orders.length ? "Clear all" : "Select all"}
                </Button>
              ) : null}
              {builder.bulk.orders.map((order) => (
                <OptionCard
                  key={order.id}
                  many
                  title={order.label}
                  detail={`${order.detail} · ${formatMoney(order.remaining)}`}
                  selected={draft.bulkIds.includes(order.id)}
                  onPress={() => {
                    tick();
                    edit((now) => ({ ...now, bulkIds: flip(now.bulkIds, order.id) }));
                  }}
                />
              ))}
              {builder.bulk.partialNote ? <Text className="text-[15px] leading-[20px] text-amber-900 dark:text-amber-300">{builder.bulk.partialNote}</Text> : null}
            </Group>
            <Group title="How should they be invoiced?">
              <View accessibilityRole="radiogroup" accessibilityLabel="How should they be invoiced?" className="gap-stack">
                <OptionCard title="One combined invoice" detail="One invoice number, every item listed under its change order" selected={draft.combine} onPress={() => edit({ combine: true })} />
                <OptionCard title="Separate invoice per CO" detail="Each change order gets its own itemized invoice" selected={!draft.combine} onPress={() => edit({ combine: false })} />
              </View>
              {draft.combine && bulkTotals.companies > 1 ? (
                <Text variant="caption">{`These change orders bill to ${bulkTotals.companies} different companies, so ${bulkTotals.companies} invoices will be created — one per company.`}</Text>
              ) : null}
            </Group>
          </View>
        ) : null}

        {usable && draft && (bulk || (target && !target.problem)) ? (
          <View>
            <BillingPeriod start={draft.periodStart} end={draft.periodEnd} onChange={(periodStart, periodEnd) => edit({ periodStart, periodEnd })} />
            <Group title="Notes (Optional)">
              <Input
                className="bg-card"
                style={{ minHeight: 64, textAlignVertical: "top" }}
                multiline
                maxLength={2000}
                accessibilityLabel="Notes (optional)"
                placeholder="Additional notes..."
                value={draft.notes}
                onChangeText={(notes) => edit({ notes })}
              />
            </Group>
            <View className="mt-group gap-inline rounded-card bg-brand p-inset">
              {bulk && bulkTotals ? (
                <>
                  <Text className="font-body-semibold text-[13px] uppercase leading-[18px] tracking-wide text-accent">
                    {`${bulkTotals.orders} ${bulkTotals.orders === 1 ? "change order" : "change orders"} · ${bulkTotals.invoices} ${bulkTotals.invoices === 1 ? "invoice" : "invoices"}`}
                  </Text>
                  <Text className="font-mono text-[34px] leading-[42px] text-brand-foreground" style={mono} numberOfLines={1} adjustsFontSizeToFit>
                    {formatMoney(bulkTotals.total)}
                  </Text>
                </>
              ) : totals && target ? (
                <>
                  <Text className="font-body-semibold text-[13px] uppercase leading-[18px] tracking-wide text-accent">Gross Amount</Text>
                  <Text className="font-mono text-[34px] leading-[42px] text-brand-foreground" style={mono} numberOfLines={1} adjustsFontSizeToFit>
                    {formatMoney(totals.gross)}
                  </Text>
                  {target.retainagePct > 0 && totals.gross > 0 ? (
                    <View className="flex-row justify-between">
                      <Text className="text-brand-foreground/60">{`Less ${target.retainagePct}% retainage`}</Text>
                      <Text className="font-mono text-brand-foreground" style={mono}>
                        {`Net: ${formatMoney(totals.net)}`}
                      </Text>
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>
          </View>
        ) : null}
      </ScrollView>
      {usable && builder && draft ? (
        <ActionBar problem={problem} saving={busy}>
          <Button variant="ghost" className="min-w-[96px]" onPress={() => router.back()}>
            Cancel
          </Button>
          <Button variant="accent" className="flex-1" onPress={() => void save()}>
            {billButton(builder, draft)}
          </Button>
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
