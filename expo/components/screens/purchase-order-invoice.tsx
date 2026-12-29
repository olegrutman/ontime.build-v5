import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";

import { BillingPeriod } from "@/components/billing-period";
import { Choice } from "@/components/choice";
import { ActionBar, Group, OptionCard } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { createPurchaseOrderInvoice, getPurchaseOrderInvoiceForm } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { markInvoicesStale } from "@/lib/invoice-create";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { formatMoney } from "@/lib/order-review";
import { type InvoiceForm, type MarkupType, chosenContract, invoiceProblem, invoiceTotals, markupValue } from "@/lib/purchase-order-extras";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const mono = { fontVariant: ["tabular-nums" as const] };
type Line = InvoiceForm["lines"][number];

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-baseline gap-item">
      <Text className={strong ? "flex-1 font-body-semibold" : "flex-1 text-muted-foreground"}>{label}</Text>
      <Text className={strong ? "font-mono text-[22px] leading-[28px]" : "font-mono"} style={mono}>
        {value}
      </Text>
    </View>
  );
}

/**
 * The website's invoice dialog for a purchase order: a supplier's invoice for a delivered order, or a Subcontractor's
 * bill to the General Contractor with its markup. It saves a draft and opens it.
 */
export function PurchaseOrderInvoiceScreen({ id }: { id: string }) {
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const fetcher = useCallback(() => getPurchaseOrderInvoiceForm({ id }), [id]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load this invoice form. Check your connection.", "This purchase order can't be invoiced from your account.");
  const form = load.state === "ready" ? load.data : null;
  const [markupType, setMarkupType] = useState<MarkupType>("percent");
  const [markup, setMarkup] = useState("");
  const [contractId, setContractId] = useState<string | null>(null);
  const [number, setNumber] = useState<string | null>(null);
  const [period, setPeriod] = useState<{ start: string | null; end: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => setProblem(null), [markupType, markup, contractId, number, period]);

  const isGc = form?.kind === "gc";
  const contract = form ? chosenContract(form, contractId) : null;
  const start = period ? period.start : (form?.period.start ?? null);
  const end = period ? period.end : (form?.period.end ?? null);
  const totals = form ? invoiceTotals(form, markupType, markup, contractId) : null;
  // The website suggests a number per agreement; the supplier's is assigned when the draft is saved.
  const suggested = isGc ? (contract?.suggestedNumber ?? "") : "";
  const numberText = number ?? suggested;

  const save = async () => {
    if (!form || saving) return;
    const wrong = invoiceProblem(form, { markupType, markup, contractId, start, end });
    if (wrong || !start || !end) return setProblem(wrong);
    setSaving(true);
    setProblem(null);
    try {
      const typedNumber = numberText.trim();
      const result = await createPurchaseOrderInvoice({
        id,
        periodStart: start,
        periodEnd: end,
        ...(typedNumber ? { number: typedNumber } : {}),
        ...(isGc && contract ? { contractId: contract.id, markup: { type: markupType, value: markupValue(markup) } } : {}),
      });
      success();
      markInvoicesStale();
      toast.show({ message: `${result.message}: ${result.number}`, symbol: "checkmark" });
      router.replace({ pathname: "/invoice/[id]", params: { id: result.invoiceId } });
    } catch (error) {
      setProblem(decisionFailure(error, "The invoice wasn't created. Check your connection and try again."));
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
      <FlatList<Line>
        className="flex-1 bg-background"
        data={form?.lines ?? []}
        keyExtractor={(line) => line.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}
        ItemSeparatorComponent={() => <View className="ml-margin h-hairline bg-border" />}
        ListHeaderComponent={
          <View className="gap-item px-margin">
            {load.state === "loading" ? <ListSkeleton label="Loading the invoice form" /> : null}
            {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            {form && totals ? (
              <>
                <View className="gap-inline">
                  <Text accessibilityRole="header" className="font-heading text-[28px] leading-[34px]">
                    {form.title}
                  </Text>
                  <Text className="text-muted-foreground">{form.intro}</Text>
                </View>
                <View className="gap-inline rounded-card bg-card p-inset">
                  <Text variant="caption">Invoice Total</Text>
                  <Text className="font-mono text-[34px] leading-[41px]" style={mono}>
                    {formatMoney(totals.total)}
                  </Text>
                  {totals.retainagePercent > 0 ? <Text variant="caption">{`Less ${totals.retainagePercent}% retainage · Net: ${formatMoney(totals.net)}`}</Text> : null}
                </View>
                {form.blocked ? (
                  <Text accessibilityRole="alert" className="text-destructive">
                    {form.blocked}
                  </Text>
                ) : null}
                <Text variant="caption" className="pt-item font-body-semibold">
                  {`PO Line Items · ${form.lines.length}`}
                </Text>
              </>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <View className="flex-row gap-item px-margin py-item">
            <View className="flex-1">
              <Text>{item.description}</Text>
              <Text variant="caption">{`Qty ${item.quantity.toLocaleString("en-US")}`}</Text>
            </View>
            <Text className="font-mono" style={mono}>
              {formatMoney(item.total)}
            </Text>
          </View>
        )}
        ListFooterComponent={
          form && totals ? (
            <View className="px-margin pt-item">
              <View className="gap-inline rounded-card bg-card p-inset">
                <Row label={form.subtotalLabel} value={formatMoney(form.subtotal)} />
                {form.tax ? <Row label={`Tax (${form.tax.percent}%)`} value={formatMoney(form.tax.amount)} /> : null}
                {isGc ? <Row label="Markup" value={formatMoney(totals.markup)} /> : null}
                <Row label="Total" value={formatMoney(totals.total)} strong />
              </View>
              {isGc ? (
                <Group title="Material Markup" note={`Supplier Cost (${formatMoney(form.subtotal)}) + Markup (${formatMoney(totals.markup)}) = ${formatMoney(totals.total)}`}>
                  <View accessibilityRole="radiogroup" accessibilityLabel="Markup type" className="flex-row gap-stack">
                    <Choice label="Percentage" selected={markupType === "percent"} onPress={() => setMarkupType("percent")} />
                    <Choice label="Flat Amount" selected={markupType === "flat"} onPress={() => setMarkupType("flat")} />
                  </View>
                  <Input
                    className="bg-card"
                    accessibilityLabel={markupType === "percent" ? "Markup percent" : "Markup amount in dollars"}
                    placeholder={markupType === "percent" ? "0 %" : "$0.00"}
                    keyboardType="decimal-pad"
                    value={markup}
                    onChangeText={setMarkup}
                    editable={!saving}
                  />
                </Group>
              ) : null}
              {isGc && form.contracts.length > 1 ? (
                <Group title="Contract">
                  {form.contracts.map((row) => (
                    <OptionCard
                      key={row.id}
                      title={row.label}
                      detail={row.retainagePercent > 0 ? `${row.retainagePercent}% retainage` : null}
                      selected={contract?.id === row.id}
                      onPress={() => {
                        setContractId(row.id);
                        setNumber(null);
                      }}
                    />
                  ))}
                </Group>
              ) : null}
              <Group title="Invoice Number" note={isGc ? null : "Leave it empty and the next number is assigned when the draft is saved."}>
                <Input
                  className="bg-card font-mono"
                  accessibilityLabel="Invoice Number"
                  placeholder={isGc ? "Invoice number" : "Assigned automatically"}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={40}
                  value={numberText}
                  onChangeText={setNumber}
                  editable={!saving}
                />
              </Group>
              <BillingPeriod start={start} end={end} onChange={(nextStart, nextEnd) => setPeriod({ start: nextStart, end: nextEnd })} />
            </View>
          ) : undefined
        }
      />
      {form ? (
        <ActionBar problem={problem} saving={saving}>
          <Button variant="ghost" className="min-w-[96px]" onPress={() => router.back()}>
            Cancel
          </Button>
          <Button variant="accent" className="flex-1" disabled={!!form.blocked} onPress={() => void save()}>
            {isGc ? "Create Invoice" : "Create Draft Invoice"}
          </Button>
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
