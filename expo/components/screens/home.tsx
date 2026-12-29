import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";

import { FieldCount, FieldProject } from "@/components/field-operations";
import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getHome, getToday, type GetHomeOutput } from "@/lib/api.gen";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { shortMoney, shortMoneySigned, signedPercent } from "@/lib/money";
import { waitingIcon } from "@/lib/project-sections";
import { greeting, healthTone } from "@/lib/projects-view";
import { symbolProps } from "@/lib/symbols";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";
import { waitingSections, type WaitingItem } from "@/lib/waiting";

type Overview = NonNullable<GetHomeOutput["overview"]>;
type FieldOps = NonNullable<GetHomeOutput["fieldOperations"]>;

const mono = { fontVariant: ["tabular-nums" as const] };

function Chevron({ open }: { open: boolean }) {
  const colors = useThemeColors();
  return (
    <SymbolView {...symbolProps(open ? "chevron.up" : "chevron.down")} size={16} tintColor={colors.mutedForeground} style={{ width: 16, height: 16 }} />
  );
}

const dayWords = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric" });
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// How many waiting cards show before "Show all": enough to act on, short enough to reach the money below.
const NEEDS_SHOWN = 4;

/** The day, who is signed in, and how the company's projects stand. */
function TodayHeader({ home }: { home: GetHomeOutput | null }) {
  const router = useRouter();
  const name = home?.firstName || "there";
  const counts: { label: string; value: number; alert?: boolean }[] = home
    ? [
        { label: "Active", value: home.counts.active },
        { label: "Setup", value: home.counts.setup },
        { label: "On hold", value: home.counts.onHold },
        { label: "Needs attention", value: home.counts.attention, alert: home.counts.attention > 0 },
      ].filter((count) => count.value > 0)
    : [];
  return (
    <View className="gap-item">
      <View className="flex-row items-center gap-item">
        <View className="flex-1">
          <Text variant="caption" className="font-body-semibold">
            {dayWords.format(new Date())}
          </Text>
          <Text accessibilityRole="header" className="font-heading-heavy text-[34px] uppercase leading-[40px]">
            Today
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Account"
          onPress={() => router.navigate("/account")}
          className="h-[44px] w-[44px] items-center justify-center rounded-full bg-brand active:opacity-80 dark:bg-card"
        >
          <Text className="font-body-semibold text-accent">{name.charAt(0).toUpperCase()}</Text>
        </Pressable>
      </View>
      <Text className="text-[15px] leading-[20px] text-muted-foreground">
        {[`${greeting()}, ${name}`, home?.company?.name].filter(Boolean).join(" · ")}
      </Text>
      {counts.length > 0 ? (
        <View className="flex-row flex-wrap gap-stack">
          {counts.map((count) => (
            <Pill key={count.label} tone={count.alert ? "amber" : "neutral"}>{`${count.value} ${count.label}`}</Pill>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** One thing waiting on the company, as a card: what it is, where, how much, and the way in. */
function NeedCard({ item }: { item: WaitingItem }) {
  const router = useRouter();
  const colors = useThemeColors();
  const amount = item.amount == null ? null : money.format(item.amount);
  const detail = [item.projectName, item.fromCompany].filter(Boolean).join(" · ");
  const inApp = item.kind === "order" || item.kind === "invoice" || item.kind === "invite" || item.kind === "field_report";
  const picture = waitingIcon(item.kind);
  return (
    <Pressable
      accessibilityRole={inApp ? "button" : "link"}
      accessibilityLabel={[item.title, detail, amount].filter(Boolean).join(", ")}
      accessibilityHint={inApp ? "Opens it for review" : "Opens on the Ontime website"}
      onPress={() => {
        if (item.kind === "order") router.push({ pathname: "/order/[id]", params: { id: item.id } });
        else if (item.kind === "invoice") router.push({ pathname: "/invoice/[id]", params: { id: item.id } });
        else if (item.kind === "field_report") router.push({ pathname: "/field-report/[id]", params: { id: item.id } });
        else if (item.kind === "invite") router.push({ pathname: "/invitation/[projectId]", params: { projectId: item.projectId } });
        else void WebBrowser.openBrowserAsync(item.url);
      }}
      className="mx-margin rounded-card bg-card p-inset active:bg-secondary"
    >
      <View className="flex-row items-start gap-item">
        <View className="h-[44px] w-[44px] items-center justify-center rounded-control bg-amber-100 dark:bg-amber-950">
          <SymbolView {...symbolProps(picture.sf, { android: picture.android })} size={22} tintColor={colors.foreground} style={{ width: 22, height: 22 }} />
        </View>
        <View className="flex-1">
          <Text className="font-body-semibold" numberOfLines={2}>
            {item.title}
          </Text>
          {detail ? (
            <Text variant="caption" numberOfLines={2}>
              {detail}
            </Text>
          ) : null}
        </View>
        {amount ? (
          <Text className="font-mono text-[15px] leading-[22px]" style={mono}>
            {amount}
          </Text>
        ) : null}
      </View>
      <View className="mt-item min-h-[44px] items-center justify-center rounded-control bg-accent">
        <Text className="font-body-semibold text-accent-foreground">{inApp ? "Review" : "Open on the website"}</Text>
      </View>
    </Pressable>
  );
}

const ROW_INK = { pos: "text-emerald-700 dark:text-emerald-300", neg: "text-destructive", neutral: "text-foreground", muted: "text-muted-foreground" };

/** The company's money at a glance: margin first, then each total as its own tile; the lines behind them open below. */
function Money({ overview }: { overview: Overview }) {
  const [open, setOpen] = useState(false);
  const totals = overview.ledger.flatMap((group) => {
    const rows = group.rows.filter((row) => row.emphasis);
    return (rows.length ? rows : group.rows.slice(0, 1)).map((row) => ({ group: group.title, row }));
  });
  return (
    <View className="gap-item">
      <View className="flex-row items-center justify-between px-margin">
        <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
          Money
        </Text>
        <Pill tone={healthTone(overview.health)}>{overview.healthLabel}</Pill>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.margin, gap: space.item }}>
        <View className="min-w-[168px] rounded-card bg-brand p-inset dark:bg-card" accessible accessibilityLabel={`${overview.marginLabel}: ${overview.margin == null ? "not known" : shortMoneySigned(overview.margin)}`}>
          <Text className="font-body-semibold text-[13px] uppercase leading-[18px] tracking-wide text-brand-foreground/70">{overview.marginLabel}</Text>
          <Text className="mt-inline font-mono text-[22px] leading-[28px] text-brand-foreground" style={mono}>
            {overview.margin == null ? "—" : shortMoneySigned(overview.margin)}
          </Text>
          {overview.marginPct != null ? (
            <Text className="font-mono text-[13px] leading-[18px] text-accent" style={mono}>
              {signedPercent(overview.marginPct)}
            </Text>
          ) : null}
        </View>
        {totals.map(({ group, row }) => (
          <View key={`${group}:${row.label}`} className="min-w-[168px] rounded-card bg-card p-inset" accessible accessibilityLabel={`${row.label}: ${row.amount == null ? "not known" : shortMoney(row.amount)}`}>
            <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
              {row.label}
            </Text>
            <Text className={cn("mt-inline font-mono text-[22px] leading-[28px]", ROW_INK[row.tone as keyof typeof ROW_INK] ?? "text-foreground")} style={mono}>
              {row.amount == null ? "—" : row.signed ? shortMoneySigned(row.amount) : shortMoney(row.amount)}
            </Text>
            <Text variant="caption">{group}</Text>
          </View>
        ))}
      </ScrollView>
      <View className="px-margin">
        <Text className="text-[15px] leading-[20px] text-muted-foreground">{overview.summary}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((value) => !value)}
          className="min-h-[44px] flex-row items-center gap-stack active:opacity-70"
        >
          <Text className="font-body-semibold text-[15px] leading-[20px]">{open ? "Hide the breakdown" : "Show the breakdown"}</Text>
          <Chevron open={open} />
        </Pressable>
        {open ? (
          <View className="gap-inset rounded-card bg-card p-inset">
            {overview.ledger.map((group) => (
              <View key={group.title}>
                <Text variant="caption" className="pb-inline font-body-semibold uppercase tracking-widest">
                  {group.title}
                </Text>
                {group.rows.map((row, index) => (
                  <View key={row.label} className={cn("flex-row items-baseline gap-item py-stack", index > 0 && "border-t-hairline border-border")}>
                    <Text className={cn("flex-1 text-[15px] leading-[20px] text-muted-foreground", row.emphasis && "font-body-semibold")}>{row.label}</Text>
                    <Text className={cn("font-mono text-[15px] leading-[20px]", ROW_INK[row.tone as keyof typeof ROW_INK] ?? "text-foreground")} style={mono}>
                      {row.amount == null ? "—" : row.signed ? shortMoneySigned(row.amount) : shortMoney(row.amount)}
                    </Text>
                  </View>
                ))}
                <Text variant="caption" className="mt-inline">
                  {group.footer}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The website's Field Operations card: closed while no report needs anyone, open when one does. */
function FieldOperations({ field }: { field: FieldOps }) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const [all, setAll] = useState(false);
  const open = chosen ?? field.needsAttention;
  const rows = all ? field.rows : field.rows.slice(0, 4);
  return (
    <View className="rounded-card bg-card">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Field Operations"
        accessibilityHint={open ? "Hides the project list" : "Shows the project list"}
        onPress={() => setChosen(!open)}
        className="min-h-[44px] rounded-card p-inset active:bg-secondary"
      >
        <View className="flex-row items-center justify-between">
          <Text className="font-heading text-[22px] leading-[28px]">Field Operations</Text>
          <Chevron open={open} />
        </View>
        <Text variant="caption">Field Reports across your projects</Text>
        <View className="mt-item flex-row flex-wrap gap-x-inset gap-y-stack">
          <FieldCount value={field.reviews} label="awaiting review" alert={field.reviews > 0} />
          <FieldCount value={`${field.reportedToday}/${field.activeProjects}`} label="reported today" />
          <FieldCount value={field.missingToday} label="missing today" />
          <FieldCount value={field.blockers} label={field.blockers === 1 ? "blocker" : "blockers"} alert={field.blockers > 0} />
          {field.draftsToSubmit ? (
            <FieldCount value={field.draftsToSubmit} label={field.draftsToSubmit === 1 ? "draft to submit" : "drafts to submit"} alert />
          ) : null}
        </View>
      </Pressable>
      {open ? (
        <View>
          {rows.map((row) => (
            <View key={row.projectId} className="border-t-hairline border-border">
              <FieldProject row={row} />
            </View>
          ))}
          {field.rows.length > 4 ? (
            <View className="border-t-hairline border-border p-stack">
              <Button variant="ghost" onPress={() => setAll((value) => !value)}>
                {all ? "Show fewer projects" : `Show all ${field.rows.length} projects`}
              </Button>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Today: what needs the company first, each with its way in; then the money, then the field. */
export function HomeScreen() {
  const padding = useTabScreenPadding();
  const colors = useThemeColors();
  const [all, setAll] = useState(false);
  const fetchHome = useCallback(() => getHome({ today: localDay() }), []);
  const home = useLoad(fetchHome, "Couldn't load your dashboard. Check your connection.");
  const today = useLoad(getToday, "Couldn't load what's waiting on you. Check your connection.");
  const data = home.load.state === "ready" ? home.load.data : null;
  // Money first, then pricing, then the field: the order people work in.
  const items = today.load.state === "ready" ? waitingSections(today.load.data.items).flatMap((section) => section.data) : [];
  const shown = all ? items : items.slice(0, NEEDS_SHOWN);
  const refreshAll = () => {
    void home.refresh("pull");
    void today.refresh("pull");
  };

  return (
    <FlatList
      className="flex-1 bg-background"
      data={shown}
      keyExtractor={(item) => `${item.kind}:${item.id}`}
      refreshControl={<RefreshControl refreshing={home.refreshing || today.refreshing} onRefresh={refreshAll} tintColor={colors.mutedForeground} />}
      contentContainerStyle={[readable, padding]}
      ListHeaderComponent={
        <View className="gap-item px-margin pb-item">
          <TodayHeader home={data} />
          <Text variant="caption" className="pt-item font-body-semibold uppercase tracking-wide">
            {items.length > 0 ? `Needs you · ${items.length}` : "Needs you"}
          </Text>
          {today.load.state === "loading" ? <ListSkeleton label="Loading what's waiting on you" /> : null}
          {today.load.state === "failed" ? (
            <LoadFailed message={today.load.message} onRetry={today.load.canRetry ? () => void today.refresh("first") : undefined} />
          ) : null}
          {today.load.state === "ready" && items.length === 0 ? (
            <Text className="text-muted-foreground">
              Nothing right now. Invoices, orders, Field Reports and project invitations show up here when they need your company.
            </Text>
          ) : null}
        </View>
      }
      ItemSeparatorComponent={() => <View className="h-[12px]" />}
      renderItem={({ item }) => <NeedCard item={item} />}
      ListFooterComponent={
        <View className="gap-group pt-item">
          {items.length > NEEDS_SHOWN ? (
            <View className="px-margin">
              <Button variant="tinted" onPress={() => setAll((value) => !value)}>
                {all ? "Show fewer" : `Show all ${items.length}`}
              </Button>
            </View>
          ) : null}
          {home.load.state === "loading" ? (
            <View accessibilityLabel="Loading your dashboard" className="mx-margin h-[168px] rounded-card bg-muted" />
          ) : null}
          {home.load.state === "failed" ? (
            <View className="px-margin">
              <LoadFailed message={home.load.message} onRetry={home.load.canRetry ? () => void home.refresh("first") : undefined} />
            </View>
          ) : null}
          {data?.overview ? <Money overview={data.overview} /> : null}
          {data?.fieldOperations ? (
            <View className="px-margin">
              <FieldOperations field={data.fieldOperations} />
            </View>
          ) : null}
        </View>
      }
    />
  );
}
