import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, SectionList, View } from "react-native";

import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed, RowSeparator, SectionTitle, WaitingRow } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getHome, getToday, type GetHomeOutput } from "@/lib/api.gen";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { shortMoney, shortMoneySigned, signedPercent } from "@/lib/money";
import { greeting, healthTone } from "@/lib/projects-view";
import { symbolProps } from "@/lib/symbols";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";
import { waitingSections } from "@/lib/waiting";

type Overview = NonNullable<GetHomeOutput["overview"]>;
type FieldOps = NonNullable<GetHomeOutput["fieldOperations"]>;
type FieldRow = FieldOps["rows"][number];

const mono = { fontVariant: ["tabular-nums" as const] };

function Chevron({ open }: { open: boolean }) {
  const colors = useThemeColors();
  return (
    <SymbolView {...symbolProps(open ? "chevron.up" : "chevron.down")} size={16} tintColor={colors.mutedForeground} style={{ width: 16, height: 16 }} />
  );
}

/** The website's navy greeting block: who is signed in and how many projects are in each state. */
function Greeting({ home }: { home: GetHomeOutput | null }) {
  const name = home?.firstName || "there";
  const company = home?.company ? `${home.company.name}, ${home.company.kind}` : null;
  const counts: { label: string; value: number; alert?: boolean }[] = home
    ? [
        { label: "Active", value: home.counts.active },
        { label: "Setup", value: home.counts.setup },
        { label: "On hold", value: home.counts.onHold },
        { label: "Needs attention", value: home.counts.attention, alert: home.counts.attention > 0 },
      ]
    : [];
  return (
    <View className="rounded-card bg-brand p-inset">
      <Text className="font-body-medium text-[13px] uppercase leading-[18px] tracking-widest text-brand-foreground/60">Dashboard</Text>
      <Text accessibilityRole="header" className="mt-inline font-heading-heavy text-[34px] uppercase leading-[40px] text-brand-foreground">
        {`${greeting()}, ${name}`}
      </Text>
      {company ? <Text className="text-[15px] leading-[20px] text-brand-foreground/60">{company}</Text> : null}
      {counts.length > 0 ? (
        <View className="mt-item flex-row flex-wrap gap-x-inset gap-y-stack">
          {counts.map((count) => (
            <View key={count.label} accessible accessibilityLabel={`${count.label}: ${count.value}`}>
              <Text className={cn("font-mono text-[22px] leading-[28px]", count.alert ? "text-accent" : "text-brand-foreground")} style={mono}>
                {count.value}
              </Text>
              <Text className="text-[13px] leading-[18px] text-brand-foreground/60">{count.label}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const ROW_INK = { pos: "text-emerald-700 dark:text-emerald-300", neg: "text-destructive", neutral: "text-foreground", muted: "text-muted-foreground" };

/** Projected margin and health; a tap opens the contract and cash lines behind it. */
function HealthCard({ overview }: { overview: Overview }) {
  const [open, setOpen] = useState(false);
  const tone = healthTone(overview.health);
  return (
    <View className="rounded-card bg-card">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${overview.marginLabel}, ${overview.healthLabel}`}
        accessibilityHint={open ? "Hides the contract and cash details" : "Shows the contract and cash details"}
        onPress={() => setOpen((value) => !value)}
        className="min-h-[44px] rounded-card p-inset active:bg-secondary"
      >
        <View className="flex-row items-center justify-between">
          <Pill tone={tone}>{overview.healthLabel}</Pill>
          <Chevron open={open} />
        </View>
        <Text variant="caption" className="mt-item font-body-semibold uppercase tracking-wide">
          {overview.marginLabel}
        </Text>
        <View className="flex-row items-baseline gap-stack">
          <Text className="font-heading-heavy text-[40px] leading-[48px]" style={mono}>
            {overview.margin == null ? "—" : shortMoneySigned(overview.margin)}
          </Text>
          {overview.marginPct != null ? (
            <Text className="font-mono text-[15px] leading-[20px] text-muted-foreground" style={mono}>
              {signedPercent(overview.marginPct)}
            </Text>
          ) : null}
        </View>
        <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{overview.summary}</Text>
      </Pressable>
      {open ? (
        <View className="gap-inset px-inset pb-inset">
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
  );
}

const ACTION_LABEL: Record<string, string> = {
  review: "Review",
  continue_draft: "Continue draft",
  view_report: "View report",
  new_report: "New Field Report",
};

// Field Operations stays on the app's own navy and amber: amber is something open, ink is received, a faint block is nothing.
const PULSE: Record<string, string> = {
  blocker: "bg-accent",
  pending: "bg-accent",
  released: "bg-foreground",
  draft: "border-hairline border-muted-foreground bg-card",
  none: "bg-muted",
};

function FieldCount({ value, label, alert }: { value: string | number; label: string; alert?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} className="flex-row items-baseline gap-inline">
      <Text className={cn("font-mono text-[17px] leading-[22px]", alert && "text-amber-700 dark:text-accent")} style={mono}>
        {value}
      </Text>
      <Text variant="caption">{label}</Text>
    </View>
  );
}

function FieldProject({ row }: { row: FieldRow }) {
  const label = ACTION_LABEL[row.action];
  return (
    <View className="gap-stack px-inset py-item">
      <View className="flex-row items-start gap-item">
        <View className="flex-1">
          <Text className="font-body-semibold">{row.projectName}</Text>
          <Text variant="caption">{row.company}</Text>
        </View>
        <View className={cn("rounded-full px-2 py-[3px]", row.tone === "attention" ? "bg-accent" : "bg-secondary")}>
          <Text
            className={cn(
              "font-body-semibold text-[11px] uppercase leading-[14px] tracking-wide",
              row.tone === "attention" ? "text-accent-foreground" : row.tone === "done" ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {row.status}
          </Text>
        </View>
      </View>
      <View accessible accessibilityLabel={`${row.projectName} five-day pulse`} className="flex-row gap-inline">
        {row.pulse.map((day) => (
          <View key={day.date} className={cn("h-[8px] flex-1 rounded-full", PULSE[day.status] ?? "bg-muted")} />
        ))}
      </View>
      {label ? (
        <Button
          variant={row.action === "review" || row.action === "continue_draft" ? "default" : "tinted"}
          accessibilityRole="link"
          accessibilityLabel={`${label}, ${row.projectName}`}
          accessibilityHint="Opens on the Ontime website"
          onPress={() => void WebBrowser.openBrowserAsync(row.url)}
        >
          {label}
        </Button>
      ) : null}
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

/** The phone's Home, in the website dashboard's order: greeting, portfolio health, what is waiting, Field Operations. */
export function HomeScreen() {
  const padding = useTabScreenPadding();
  const colors = useThemeColors();
  const fetchHome = useCallback(() => getHome({ today: localDay() }), []);
  const home = useLoad(fetchHome, "Couldn't load your dashboard. Check your connection.");
  const today = useLoad(getToday, "Couldn't load what's waiting on you. Check your connection.");
  const data = home.load.state === "ready" ? home.load.data : null;
  const items = today.load.state === "ready" ? today.load.data.items : [];
  const refreshAll = () => {
    void home.refresh("pull");
    void today.refresh("pull");
  };

  return (
    <SectionList
      className="flex-1 bg-background"
      sections={waitingSections(items)}
      keyExtractor={(item) => `${item.kind}:${item.id}`}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={home.refreshing || today.refreshing} onRefresh={refreshAll} tintColor={colors.mutedForeground} />}
      contentContainerStyle={[readable, padding]}
      ListHeaderComponent={
        <View className="gap-item px-margin">
          <Greeting home={data} />
          {home.load.state === "loading" ? (
            <View accessibilityLabel="Loading your dashboard" className="h-[168px] rounded-card bg-muted" />
          ) : null}
          {home.load.state === "failed" ? (
            <LoadFailed message={home.load.message} onRetry={home.load.canRetry ? () => void home.refresh("first") : undefined} />
          ) : null}
          {data?.overview ? <HealthCard overview={data.overview} /> : null}
          <Text className="pt-item font-heading text-[22px] leading-[28px]">Waiting on you</Text>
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
      renderSectionHeader={({ section }) => <SectionTitle>{section.title}</SectionTitle>}
      ItemSeparatorComponent={RowSeparator}
      renderItem={({ item }) => <WaitingRow item={item} />}
      ListFooterComponent={
        data?.fieldOperations ? (
          <View className="px-margin pt-group">
            <FieldOperations field={data.fieldOperations} />
          </View>
        ) : undefined
      }
    />
  );
}
