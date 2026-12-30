import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { SymbolView } from "expo-symbols";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppTabBar } from "@/components/app-tab-bar";
import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { StageStrip, StepBars } from "@/components/stage-strip";
import { Text } from "@/components/ui/Text";
import { listInvoices, type ListInvoicesOutput } from "@/lib/api.gen";
import { invoicesVersion } from "@/lib/invoice-create";
import { invoiceStatus } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { formatMoney } from "@/lib/order-review";
import { invoiceStages, invoiceSteps, startingStage, unpaidAge } from "@/lib/pipeline";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type InvoiceRow = ListInvoicesOutput["invoices"][number];
const mono = { fontVariant: ["tabular-nums" as const] };

/** One invoice as a pipeline card: number and how long it has gone unpaid, the other company, its five bars, the amount and its next step. */
function InvoiceCard({ invoice, onPress }: { invoice: InvoiceRow; onPress: () => void }) {
  const amount = formatMoney(invoice.total);
  const status = invoiceStatus(invoice.status, invoice.paymentSent);
  const age = unpaidAge(invoice);
  const company = invoice.otherCompany ? (invoice.sentByMe ? `To ${invoice.otherCompany}` : `From ${invoice.otherCompany}`) : invoice.sentByMe ? "Sent by your company" : "Received";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[`Invoice ${invoice.number}`, company, status, age?.label, amount, invoice.todo].filter(Boolean).join(", ")}
      accessibilityHint="Opens the invoice"
      onPress={onPress}
      className="mx-margin mt-stack rounded-card border border-border bg-card p-inset active:bg-secondary"
    >
      <View className="flex-row items-center justify-between gap-stack">
        <View className="rounded-[6px] bg-secondary px-[7px] py-[2px]">
          <Text className="font-mono text-[12px] leading-[16px] text-muted-foreground" style={mono}>
            {invoice.number}
          </Text>
        </View>
        {age ? <Pill tone={age.late ? "red" : "amber"}>{age.label}</Pill> : null}
      </View>
      <Text className="mt-stack font-body-semibold text-[16px] leading-[21px]" numberOfLines={2}>
        {company}
      </Text>
      <Text className="mt-[2px] text-[13px] leading-[18px] text-muted-foreground">{status}</Text>
      <View className="mt-item">
        <StepBars steps={invoiceSteps(invoice.status, invoice.paymentSent)} label={status} />
      </View>
      <View className="mt-item min-h-[44px] flex-row items-center justify-between gap-item">
        <Text className="flex-1 font-mono text-[18px] leading-[24px]" style={mono} numberOfLines={1} adjustsFontSizeToFit>
          {amount}
        </Text>
        {invoice.todo ? (
          <View className="min-h-[44px] max-w-[62%] items-center justify-center rounded-control bg-brand px-inset dark:bg-accent">
            <Text numberOfLines={2} className="text-center font-body-semibold text-[14px] leading-[18px] text-brand-foreground dark:text-accent-foreground">
              {invoice.todo}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** A project's invoices as a pipeline: stages from To approve to Paid across the top, the chosen stage's cards below, the bottom bar beneath. */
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
  const invoices = load.state === "ready" ? load.data.invoices : [];
  const stages = invoiceStages(invoices);
  const [chosen, setChosen] = useState<string | null>(null);
  const stageKey = stages.some((stage) => stage.key === chosen) ? (chosen as string) : startingStage(stages);
  const shown = stages.find((stage) => stage.key === stageKey)?.data ?? [];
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
        data={shown}
        keyExtractor={(invoice) => invoice.id}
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
              {load.state === "ready" && invoices.length === 0 ? (
                <Text className="mt-group text-muted-foreground">
                  Invoices your company sends or receives on this project will show here.{canStart ? " Start one with the amber + button below." : ""}
                </Text>
              ) : null}
            </View>
            {invoices.length > 0 ? <StageStrip stages={stages} chosen={stageKey} onChoose={setChosen} noun="invoice" /> : null}
            {invoices.length > 0 && shown.length === 0 ? <Text className="px-margin pt-margin text-muted-foreground">Nothing in this stage right now.</Text> : null}
          </View>
        }
        renderItem={({ item }) => <InvoiceCard invoice={item} onPress={() => router.push({ pathname: "/invoice/[id]", params: { id: item.id } })} />}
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
