import { Stack, useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useRef, useState } from "react";
import { Pressable, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BAR, Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed, RowSeparator, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getProjectSchedule } from "@/lib/api.gen";
import { invoicesVersion } from "@/lib/invoice-create";
import { readable } from "@/lib/layout";
import { formatMoney } from "@/lib/order-review";
import { type Schedule, type ScheduleCard, type ScheduleLine, pct1, pct2, scheduleTone, startsOpen } from "@/lib/schedule";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

type OrderSchedule = Schedule["orderSchedules"][number];
/** One row of an open card: a schedule line, or a change-order schedule's line. */
type Row = { kind: "line"; key: string; number: number; line: ScheduleLine } | { kind: "order-line"; key: string; number: number; line: OrderSchedule["lines"][number] };
type Card = { key: string; heading: string | null; schedule?: ScheduleCard; order?: OrderSchedule; data: Row[] };

/** How much of a value is billed: green once it is all billed, red when more than its value went out. */
function BilledBar({ pct, overbilled = false }: { pct: number; overbilled?: boolean }) {
  return (
    <View className="h-[6px] overflow-hidden rounded-full bg-muted" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View className={cn("h-full rounded-full", overbilled ? BAR.red : pct >= 100 ? BAR.green : BAR.amber)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </View>
  );
}

/** A project's Schedule of Values as on the website: each agreement's schedule with what is billed on every line, and the schedules of approved change orders. */
export function ProjectScheduleScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => getProjectSchedule({ id: projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the Schedule of Values. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const isOpen = (key: string) => toggled[key] ?? (data ? startsOpen(data) : false);
  const flip = (key: string) => setToggled((current) => ({ ...current, [key]: !isOpen(key) }));

  // An invoice made on another screen changes what is billed here.
  const seen = useRef(invoicesVersion());
  useFocusEffect(
    useCallback(() => {
      if (seen.current !== invoicesVersion()) {
        seen.current = invoicesVersion();
        void refresh("pull");
      }
    }, [refresh]),
  );

  const cards: Card[] = data
    ? [
        ...data.sections.flatMap((section) =>
          section.schedules.map((schedule, index) => ({
            key: schedule.id,
            heading: index === 0 ? section.title : null,
            schedule,
            data: isOpen(schedule.id) ? schedule.lines.map((line, at): Row => ({ kind: "line", key: line.id, number: at + 1, line })) : [],
          })),
        ),
        ...data.orderSchedules.map((order, index) => ({
          key: order.id,
          heading: index === 0 ? "Change Order Schedules" : null,
          order,
          data: isOpen(order.id) ? order.lines.map((line, at): Row => ({ kind: "order-line", key: line.id, number: at + 1, line })) : [],
        })),
      ]
    : [];
  const start = data?.newInvoice ?? null;

  const header = (card: Card) => {
    const open = isOpen(card.key);
    const schedule = card.schedule;
    const order = card.order;
    const title = schedule ? schedule.name : (order?.name ?? "");
    const marks = schedule ? schedule.marks.map((mark) => mark.label) : order?.fullyBilled ? ["Fully Billed"] : [];
    const summary = schedule ? schedule.summary : order ? `${order.lines.length} ${order.lines.length === 1 ? "line" : "lines"} · ${pct1(order.pctBilled)} billed` : "";
    return (
      <View className="pt-item">
        {card.heading ? (
          <View className="gap-inline px-margin pb-stack pt-item">
            <View className="flex-row items-end justify-between gap-item">
              <Text variant="caption" className="flex-1 font-body-semibold uppercase tracking-wide">
                {card.heading}
              </Text>
              {order && data ? (
                <Text variant="caption" className="font-mono text-foreground" style={mono}>
                  {`${formatMoney(data.ordersTotal)} · ${formatMoney(data.ordersBilled)} billed`}
                </Text>
              ) : null}
            </View>
            {order ? <Text variant="caption">Each approved fixed-price change order is billed on its own schedule. The base contract SOV stays unchanged.</Text> : null}
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={[title, schedule?.kind, summary, schedule?.extra, schedule?.billedSummary, ...marks].filter(Boolean).join(", ")}
          onPress={() => flip(card.key)}
          className={cn("mx-margin min-h-[64px] flex-row items-start gap-item bg-card p-inset active:bg-secondary", open ? "rounded-t-card" : "rounded-card")}
        >
          <View className="pt-[4px]">
            <SymbolView {...symbolProps(open ? "chevron.down" : "chevron.right")} size={16} tintColor={colors.mutedForeground} style={{ width: 16, height: 16 }} />
          </View>
          <View className="flex-1 gap-inline">
            <Text className="font-body-semibold">{title}</Text>
            <Text variant="caption" className="font-mono" style={mono}>
              {summary}
            </Text>
            {schedule?.extra ? <Text variant="caption">{schedule.extra}</Text> : null}
            {schedule?.billedSummary ? (
              <View className="gap-inline pt-inline">
                <BilledBar pct={schedule.billedPct} />
                <Text variant="caption" className="font-mono" style={mono}>
                  {schedule.billedSummary}
                </Text>
              </View>
            ) : null}
            {order ? (
              <Text variant="caption" className="font-mono" style={mono}>
                {`${formatMoney(order.total)} · ${formatMoney(order.billed)} billed`}
              </Text>
            ) : null}
            <View className="flex-row flex-wrap gap-inline">
              {schedule ? <Pill>{schedule.kind}</Pill> : null}
              {schedule?.marks.map((mark) => (
                <Pill key={mark.label} tone={scheduleTone(mark.tone)}>
                  {mark.label}
                </Pill>
              ))}
              {order?.fullyBilled ? <Pill tone="green">Fully Billed</Pill> : null}
            </View>
          </View>
        </Pressable>
        {open && schedule && (schedule.notice || schedule.lines.length === 0) ? (
          <View className="mx-margin gap-stack bg-card px-inset pb-item">
            {schedule.notice ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{schedule.notice}</Text> : null}
            {schedule.lines.length === 0 ? <Text className="text-muted-foreground">No line items yet. Lines are added on the website.</Text> : null}
          </View>
        ) : null}
        {open && order && order.lines.length === 0 ? (
          <View className="mx-margin bg-card px-inset pb-item">
            <Text className="text-muted-foreground">No priced lines on this change order yet</Text>
          </View>
        ) : null}
      </View>
    );
  };

  const footer = (card: Card) => {
    if (!isOpen(card.key)) return null;
    const schedule = card.schedule;
    const order = card.order;
    if (order) {
      return (
        <View className="mx-margin rounded-b-card bg-card px-inset pb-inset pt-item">
          <Button variant="tinted" onPress={() => router.push({ pathname: "/order/[id]", params: { id: order.orderId } })}>
            Open change order
          </Button>
        </View>
      );
    }
    if (!schedule) return null;
    return (
      <View className="mx-margin rounded-b-card bg-card px-inset pb-inset">
        {schedule.total ? (
          <View className="flex-row flex-wrap justify-between gap-item border-t border-border pt-item">
            <Text variant="caption" className="font-mono" style={mono}>
              {schedule.total}
            </Text>
            {schedule.billed ? (
              <Text variant="caption" className="font-mono" style={mono}>
                {schedule.billed}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <>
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
      <SectionList
        className="flex-1 bg-background"
        sections={cards}
        keyExtractor={(row) => row.key}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (start ? 0 : insets.bottom) + space.group }]}
        ListHeaderComponent={
          <View className="px-margin">
            <ScreenTitle {...(data ? { eyebrow: data.project.name } : {})}>Schedule of Values</ScreenTitle>
            {load.state === "loading" ? <ListSkeleton label="Loading the Schedule of Values" /> : null}
            {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            {data?.empty ? (
              <View className="gap-inline pt-group">
                <Text className="font-body-semibold">{data.empty.title}</Text>
                <Text className="text-muted-foreground">{data.empty.detail}</Text>
              </View>
            ) : null}
          </View>
        }
        ListFooterComponent={
          data && data.missing.length > 0 ? (
            <View className="mx-margin mt-group gap-stack rounded-card bg-amber-100 p-inset dark:bg-amber-950">
              <Text className="font-body-semibold text-amber-900 dark:text-amber-300">Contracts Missing SOV</Text>
              <Text className="text-[15px] leading-[20px] text-amber-900 dark:text-amber-300">The following contracts need a Schedule of Values before you can bill against them. Create or upload it on the website.</Text>
              {data.missing.map((contract) => (
                <Text key={contract.id} className="font-body-medium text-amber-900 dark:text-amber-300">
                  {contract.label}
                </Text>
              ))}
            </View>
          ) : undefined
        }
        renderSectionHeader={({ section }) => header(section)}
        renderSectionFooter={({ section }) => footer(section)}
        renderItem={({ item }) => {
          if (item.kind === "order-line") {
            const line = item.line;
            return (
              <View className="mx-margin bg-card px-inset">
                <RowSeparator />
                <View className="gap-inline py-item">
                  <View className="flex-row items-start gap-item">
                    <Text className="flex-1 font-body-medium">{`${item.number}. ${line.name}`}</Text>
                    <Text className="font-mono text-[15px] leading-[22px]" style={mono}>
                      {formatMoney(line.value)}
                    </Text>
                  </View>
                  <Text variant="caption" className="font-mono" style={mono}>
                    {`${pct2(line.pct)} · ${formatMoney(line.billed)} billed · ${formatMoney(line.remaining)} remaining`}
                  </Text>
                </View>
              </View>
            );
          }
          const line = item.line;
          return (
            <View className="mx-margin bg-card px-inset">
              <RowSeparator />
              <View className="gap-inline py-item">
                <View className="flex-row items-start gap-item">
                  <Text className="flex-1 font-body-medium">{`${item.number}. ${line.name}`}</Text>
                  <View className="items-end">
                    <Text className="font-mono text-[15px] leading-[22px]" style={mono}>
                      {formatMoney(line.value)}
                    </Text>
                    <Text variant="caption" className="font-mono" style={mono}>
                      {pct2(line.pct)}
                    </Text>
                  </View>
                </View>
                {line.tag ? (
                  <View className="flex-row">
                    <Pill>{line.tag}</Pill>
                  </View>
                ) : null}
                {line.value > 0 ? (
                  <View className="gap-inline">
                    <BilledBar pct={line.billedPct} overbilled={line.overbilled} />
                    <View className="flex-row flex-wrap justify-between gap-item">
                      <Text variant="caption" className={cn("font-mono", line.overbilled ? "text-destructive" : "")} style={mono}>
                        {line.billedLabel}
                      </Text>
                      <Text variant="caption" className="font-mono" style={mono}>
                        {`${formatMoney(line.remaining)} remaining`}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>
            </View>
          );
        }}
      />
      {start ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="gap-stack px-margin pt-item">
            {start.blocker ? (
              <Text variant="caption">{start.blocker}</Text>
            ) : (
              <Button variant="accent" onPress={() => router.push({ pathname: "/schedule-invoice/[projectId]", params: { projectId } })}>
                {start.label}
              </Button>
            )}
          </View>
        </View>
      ) : null}
    </>
  );
}
