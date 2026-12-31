import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { SymbolView } from "expo-symbols";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppTabBar } from "@/components/app-tab-bar";
import { MiniSheet } from "@/components/invoice-paper";
import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Text } from "@/components/ui/Text";
import { listInvoices, type ListInvoicesOutput } from "@/lib/api.gen";
import { invoicesVersion } from "@/lib/invoice-create";
import { dayLabel } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { formatMoney } from "@/lib/order-review";
import { invoiceMark, invoiceSides, invoiceStages, onInvoiceSide, startingStage, type InvoiceSide } from "@/lib/pipeline";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

type InvoiceRow = ListInvoicesOutput["invoices"][number];
type Entry = { kind: "invoice"; invoice: InvoiceRow } | { kind: "title" };
const mono = { fontVariant: ["tabular-nums" as const] };

/** One invoice as a slip of paper: a small sheet with its status dot, number, the other company, then the amount over its status mark. */
function InvoiceSlip({ invoice, showWay, onPress }: { invoice: InvoiceRow; showWay: boolean; onPress: () => void }) {
  const amount = formatMoney(invoice.total);
  const mark = invoiceMark(invoice);
  const company = invoice.otherCompany ?? (invoice.sentByMe ? "Sent by your company" : "Received");
  const way = invoice.sentByMe ? "Sent" : "Received";
  const day = dayLabel(invoice.since);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[`Invoice ${invoice.number}`, invoice.otherCompany ? `${invoice.sentByMe ? "to" : "from"} ${invoice.otherCompany}` : company, mark.label, amount, invoice.todo].filter(Boolean).join(", ")}
      accessibilityHint="Opens the invoice"
      onPress={onPress}
      className="mx-margin mt-stack min-h-[88px] flex-row items-center gap-inset rounded-card border border-border bg-card p-item active:bg-secondary"
    >
      <MiniSheet tone={mark.tone} symbol={invoice.status === "PAID" ? "checkmark" : invoice.status === "APPROVED" && invoice.paymentSent ? "arrow.right" : undefined} />
      <View className="flex-1">
        <Text className="font-mono text-[12px] leading-[16px] text-muted-foreground" style={mono}>
          {showWay ? `${invoice.number} · ${way}` : invoice.number}
        </Text>
        <Text className="font-body-semibold text-[16px] leading-[21px]">{company}</Text>
        {invoice.todo ? (
          <Text className="text-[13px] leading-[18px] font-body-semibold">{invoice.todo}</Text>
        ) : day ? (
          <Text className="text-[13px] leading-[18px] text-muted-foreground">{day}</Text>
        ) : null}
      </View>
      <View className="items-end gap-[6px]">
        <Text className="font-mono text-[17px] leading-[22px]" style={mono}>
          {amount}
        </Text>
        <Pill tone={mark.tone}>{mark.label}</Pill>
      </View>
    </Pressable>
  );
}

/** Sent or received: one full-width switch above the stages, each side with its count. */
function SideSwitch({ sides, chosen, onChoose }: { sides: { key: InvoiceSide; label: string; count: number }[]; chosen: InvoiceSide; onChoose: (key: InvoiceSide) => void }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel="Sent or received" className="mx-margin mt-item flex-row rounded-card border border-border bg-secondary p-[3px]">
      {sides.map((side) => {
        const selected = side.key === chosen;
        return (
          <Pressable
            key={side.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${side.label}, ${side.count} ${side.count === 1 ? "invoice" : "invoices"}`}
            onPress={() => onChoose(side.key)}
            className={cn("min-h-[44px] flex-1 flex-row items-center justify-center gap-[6px] rounded-[10px] px-inline", selected ? "bg-card" : "active:opacity-60")}
          >
            <Text className={cn("font-body-semibold text-[14px] leading-[19px]", selected ? "text-foreground" : "text-muted-foreground")}>{side.label}</Text>
            <Text className="font-mono text-[13px] leading-[19px] text-muted-foreground" style={mono}>
              {side.count}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The stages as a row of chips: each with its count, the chosen one filled, a dot where something waits on the company. */
function StageChips({ stages, chosen, onChoose }: { stages: { key: string; title: string; yours: boolean; data: unknown[] }[]; chosen: string; onChoose: (key: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityRole="tablist" contentContainerClassName="gap-stack px-margin pb-inline pt-item">
      {stages.map((stage) => {
        const selected = stage.key === chosen;
        return (
          <Pressable
            key={stage.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${stage.title}, ${stage.data.length} ${stage.data.length === 1 ? "invoice" : "invoices"}${stage.yours ? ", waiting on you" : ""}`}
            onPress={() => onChoose(stage.key)}
            className={cn(
              "min-h-[44px] flex-row items-center gap-[6px] rounded-full border px-inset",
              selected ? "border-brand bg-brand active:opacity-90 dark:border-accent dark:bg-accent" : "border-border bg-card active:bg-secondary",
            )}
          >
            {stage.yours && !selected ? <View className="h-[7px] w-[7px] rounded-full bg-accent" /> : null}
            <Text className={cn("font-body-semibold text-[14px] leading-[19px]", selected ? "text-brand-foreground dark:text-accent-foreground" : "text-muted-foreground")}>{stage.title}</Text>
            <Text className={cn("font-mono text-[14px] leading-[19px]", selected ? "text-accent dark:text-accent-foreground" : "text-muted-foreground")} style={mono}>
              {stage.data.length}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A project's invoices as paper slips: the stages from To approve to Paid as chips, the chosen stage's slips first, the rest under "Also on this project". */
export function ProjectInvoicesScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listInvoices({ projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(
    fetcher,
    "Couldn't load the invoices. Check your connection.",
    "This project isn't available to your account.",
  );
  const everyInvoice = load.state === "ready" ? load.data.invoices : [];
  const sides = invoiceSides(everyInvoice);
  const [pickedSide, setPickedSide] = useState<InvoiceSide>("all");
  const side: InvoiceSide = sides.length > 0 ? pickedSide : "all";
  const invoices = onInvoiceSide(everyInvoice, side);
  const stages = invoiceStages(invoices);
  const [chosen, setChosen] = useState<string | null>(null);
  const stageKey = stages.some((stage) => stage.key === chosen) ? (chosen as string) : startingStage(stages);
  const shown = stages.find((stage) => stage.key === stageKey)?.data ?? [];
  const rest = invoices.filter((invoice) => !shown.includes(invoice));
  const entries: Entry[] = [
    ...shown.map((invoice) => ({ kind: "invoice" as const, invoice })),
    ...(rest.length > 0 ? [{ kind: "title" as const }, ...rest.map((invoice) => ({ kind: "invoice" as const, invoice }))] : []),
  ];
  const canStart = load.state === "ready" && Boolean(load.data.newInvoice || (load.data.newScheduleInvoice && !load.data.newScheduleInvoice.blocker));
  const blocker = load.state === "ready" && !load.data.newInvoice ? (load.data.newScheduleInvoice?.blocker ?? null) : null;
  // An invoice made, sent or removed on another screen shows when the person comes back.
  const seen = useRef(invoicesVersion());
  useFocusEffect(
    useCallback(() => {
      if (seen.current !== invoicesVersion()) {
        seen.current = invoicesVersion();
        void refresh("pull");
      }
    }, [refresh]),
  );

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: false }} />
      <FlatList
        className="flex-1 bg-background"
        data={entries}
        keyExtractor={(entry) => (entry.kind === "invoice" ? entry.invoice.id : "also")}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: insets.top + space.stack, paddingBottom: space.group }]}
        ListHeaderComponent={
          <View>
            <View className="px-margin">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                hitSlop={8}
                onPress={() => (router.canGoBack() ? router.back() : router.replace({ pathname: "/project/[id]", params: { id: projectId } }))}
                className="min-h-[44px] flex-row items-center gap-inline active:opacity-60"
              >
                <SymbolView {...symbolProps("chevron.left")} size={22} tintColor={colors.mutedForeground} style={{ width: 22, height: 22 }} />
                <Text numberOfLines={1} className="flex-1 font-body-semibold text-[15px] leading-[20px] text-muted-foreground">
                  Project
                </Text>
              </Pressable>
              <Text accessibilityRole="header" className="mt-inline font-heading text-[32px] uppercase leading-[34px]">
                Invoices
              </Text>
              {load.state === "loading" ? <ListSkeleton label="Loading the invoices" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
              {load.state === "ready" && everyInvoice.length === 0 ? (
                <Text className="mt-group text-muted-foreground">
                  Invoices your company sends or receives on this project will show here.{canStart ? " Start one with the amber + button below." : ""}
                </Text>
              ) : null}
            </View>
            {sides.length > 0 ? <SideSwitch sides={sides} chosen={side} onChoose={setPickedSide} /> : null}
            {invoices.length > 0 ? <StageChips stages={stages} chosen={stageKey} onChoose={setChosen} /> : null}
            {invoices.length > 0 && shown.length === 0 ? <Text className="px-margin pt-margin text-muted-foreground">Nothing in this stage right now.</Text> : null}
          </View>
        }
        renderItem={({ item }) =>
          item.kind === "invoice" ? (
            <InvoiceSlip invoice={item.invoice} showWay={sides.length > 0 && side === "all"} onPress={() => router.push({ pathname: "/invoice/[id]", params: { id: item.invoice.id } })} />
          ) : (
            <Text accessibilityRole="header" className="px-margin pb-inline pt-group font-body-semibold text-[11px] uppercase leading-[14px] tracking-wider text-muted-foreground">
              {side === "sent" ? "Also sent" : side === "received" ? "Also received" : "Also on this project"}
            </Text>
          )
        }
        ListFooterComponent={
          blocker ? (
            <Text variant="caption" className="px-margin pt-margin">
              {blocker}
            </Text>
          ) : undefined
        }
      />
      <AppTabBar active="projects" projectId={projectId} />
    </View>
  );
}
