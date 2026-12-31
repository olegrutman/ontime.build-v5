import { SymbolView } from "expo-symbols";
import { View } from "react-native";

import { BAR } from "@/components/pill";
import { Text } from "@/components/ui/Text";
import type { GetInvoiceOutput } from "@/lib/api.gen";
import { dayLabel } from "@/lib/invoice-review";
import { formatMoney } from "@/lib/order-review";
import { invoiceStamp, invoiceTimeline, type MarkTone } from "@/lib/pipeline";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };
// Stamp ink, light and dark; a plain status stays quiet.
const INK: Record<MarkTone, string> = {
  green: "text-emerald-700 dark:text-emerald-300",
  amber: "text-amber-700 dark:text-amber-300",
  red: "text-red-700 dark:text-red-300",
  neutral: "text-muted-foreground",
};
const EDGE: Record<MarkTone, string> = {
  green: "border-emerald-700 dark:border-emerald-300",
  amber: "border-amber-700 dark:border-amber-300",
  red: "border-red-700 dark:border-red-300",
  neutral: "border-muted-foreground",
};

/** A small sheet of paper standing for one invoice in the list, with a dot in its corner for where it stands. */
export function MiniSheet({ tone, symbol }: { tone: MarkTone; symbol?: "checkmark" | "arrow.right" }) {
  const colors = useThemeColors();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="h-[62px] w-[48px] rounded-[5px] border border-border bg-background px-[6px] pt-[7px]">
      <View className="mb-[6px] h-[4px] w-[55%] rounded-full bg-brand dark:bg-foreground" />
      <View className="mb-[4px] h-[3px] rounded-full bg-secondary" />
      <View className="mb-[4px] h-[3px] w-[80%] rounded-full bg-secondary" />
      <View className="mb-[4px] h-[3px] rounded-full bg-secondary" />
      <View className="mb-[4px] h-[3px] w-[60%] rounded-full bg-secondary" />
      <View className="h-[3px] w-[40%] self-end rounded-full bg-muted-foreground/40" />
      <View className={cn("absolute -bottom-[6px] -right-[6px] h-[20px] w-[20px] items-center justify-center rounded-full border-2 border-card", BAR[tone])}>
        {symbol ? <SymbolView {...symbolProps(symbol)} size={11} tintColor={colors.card} style={{ width: 11, height: 11 }} /> : null}
      </View>
    </View>
  );
}

function Label({ children }: { children: string }) {
  return <Text className="font-body-semibold text-[11px] uppercase leading-[14px] tracking-wider text-muted-foreground">{children}</Text>;
}

/** The invoice as a sheet of paper: issuer, who it bills, the work billed, the total due, a stamp for where it stands, then its history. */
export function InvoicePaper({ invoice, waitingOnMe }: { invoice: GetInvoiceOutput; waitingOnMe: boolean }) {
  const colors = useThemeColors();
  const stamp = invoiceStamp(invoice, waitingOnMe);
  // "Dec 1 – Dec 31, 2026": the year is said once when both days share it.
  const from = dayLabel(invoice.periodStart);
  const to = dayLabel(invoice.periodEnd);
  const period = from && to ? `${from.slice(-4) === to.slice(-4) ? from.replace(/, \d{4}$/, "") : from} – ${to}` : null;
  const sent = dayLabel(invoice.submittedAt);
  const dashed = { borderBottomWidth: 1, borderStyle: "dashed" as const, borderColor: colors.border };
  const sums = [
    ...(invoice.subtotal != null && invoice.subtotal !== invoice.total ? [{ label: "Subtotal", value: formatMoney(invoice.subtotal) }] : []),
    ...(invoice.retainage ? [{ label: "Retainage held", value: formatMoney(invoice.retainage) }] : []),
  ];
  return (
    <View className="mx-inset rounded-[8px] border-hairline border-border bg-card p-margin shadow-sm">
      <View className="flex-row items-start justify-between gap-item border-b-2 border-brand pb-item dark:border-foreground">
        <Text accessibilityRole="header" className="flex-1 font-heading-heavy text-[22px] uppercase leading-[26px]">
          {invoice.fromCompany ?? "Invoice"}
        </Text>
        <View className="items-end">
          <Text className="font-heading text-[15px] uppercase leading-[18px] tracking-widest text-muted-foreground">Invoice</Text>
          <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
            {invoice.number}
          </Text>
        </View>
      </View>

      <View className="flex-row gap-inset pt-item">
        <View className="flex-1">
          <Label>Bill to</Label>
          <Text className="mt-[2px] font-body-semibold text-[15px] leading-[20px]">{invoice.toCompany ?? "—"}</Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground">{invoice.projectName}</Text>
        </View>
        {period || sent ? (
          <View className="flex-1">
            <Label>{period ? "Period" : "Sent"}</Label>
            <Text className="mt-[2px] font-body-semibold text-[15px] leading-[20px]">{period ?? sent ?? ""}</Text>
            {period && sent ? <Text className="text-[13px] leading-[18px] text-muted-foreground">Sent {sent}</Text> : null}
          </View>
        ) : null}
      </View>

      {invoice.lines.length > 0 ? (
        <View className="pt-inset">
          <Label>{invoice.lines.length === 1 ? "Work billed" : `Work billed · ${invoice.lines.length} lines`}</Label>
          {invoice.lines.map((line) => (
            <View key={line.id} className="flex-row items-start gap-item py-[10px]" style={dashed}>
              <View className="flex-1">
                <Text className="text-[15px] leading-[20px]">{line.description}</Text>
                {line.note && line.note !== line.description ? <Text className="mt-[2px] text-[13px] leading-[18px] text-muted-foreground">{line.note}</Text> : null}
                {line.rejectionReason ? <Text className="mt-[2px] font-body-semibold text-[13px] leading-[18px]">Rejected: {line.rejectionReason}</Text> : null}
              </View>
              <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
                {formatMoney(line.amount)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {sums.length > 0 ? (
        <View className="pt-stack">
          {sums.map((row) => (
            <View key={row.label} className="min-h-[28px] flex-row items-center gap-item">
              <Text className="flex-1 text-[14px] leading-[19px] text-muted-foreground">{row.label}</Text>
              <Text className="font-mono text-[14px] leading-[19px] text-muted-foreground" style={mono}>
                {row.value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View className="mt-stack flex-row items-end justify-between gap-item border-t-2 border-brand pt-stack dark:border-foreground">
        <Text className="font-heading text-[17px] uppercase leading-[30px] tracking-widest">Total due</Text>
        <Text className="flex-1 text-right font-mono text-[28px] leading-[34px]" style={mono} numberOfLines={1} adjustsFontSizeToFit>
          {formatMoney(invoice.total)}
        </Text>
      </View>

      <View
        accessible
        accessibilityLabel={[stamp.title, stamp.detail].filter(Boolean).join(", ")}
        className={cn("mb-stack mr-stack mt-margin items-center self-end rounded-[8px] border-[3px] px-item py-[6px]", EDGE[stamp.tone])}
        style={{ transform: [{ rotate: "-8deg" }] }}
      >
        <Text className={cn("font-heading-heavy text-[30px] uppercase leading-[36px] tracking-widest", INK[stamp.tone])}>{stamp.title}</Text>
        {stamp.detail ? (
          <Text className={cn("font-mono text-[11px] uppercase leading-[15px]", INK[stamp.tone])} style={mono}>
            {stamp.detail}
          </Text>
        ) : null}
      </View>

      <Label>History</Label>
      <View className="gap-[6px] pt-stack">
        {invoiceTimeline(invoice).map((item) => (
          <View
            key={item.label}
            className="flex-row items-start gap-stack"
            accessible
            accessibilityLabel={[item.label, item.detail, item.state === "done" ? "done" : item.state === "waiting" ? "waiting" : "not yet"].filter(Boolean).join(", ")}
          >
            <View
              className={cn(
                "mt-[6px] h-[8px] w-[8px] rounded-full",
                item.state === "done" ? "bg-brand dark:bg-foreground" : item.state === "waiting" ? "bg-accent" : "border border-muted-foreground",
              )}
            />
            <Text className={cn("flex-1 text-[14px] leading-[19px]", item.state === "idle" ? "text-muted-foreground" : undefined)}>
              <Text className={cn("font-body-semibold text-[14px] leading-[19px]", item.state === "idle" ? "text-muted-foreground" : undefined)}>{item.label}</Text>
              {item.detail ? `  ${item.detail}` : ""}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
