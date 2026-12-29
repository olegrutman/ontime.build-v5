import { Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FieldCount, FieldProject } from "@/components/field-operations";
import { KpiCard } from "@/components/kpi-card";
import { Pill } from "@/components/pill";
import { ListRow, LoadFailed, RowSeparator, SectionTitle, WaitingRow } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getProjectOverview, getToday } from "@/lib/api.gen";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { shortMoneySigned, signedPercent } from "@/lib/money";
import {
  attentionToShow,
  headerHealth,
  menuBadgeTotal,
  rememberMenu,
  statusWords,
  type Overview,
  type OverviewAttention,
  type OverviewCard,
} from "@/lib/project-overview";
import { healthTone } from "@/lib/projects-view";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";
import { waitingSections, type WaitingItem } from "@/lib/waiting";

const mono = { fontVariant: ["tabular-nums" as const] };

type Hero = NonNullable<Overview["hero"]>;
type Field = NonNullable<Overview["field"]>;
type Company = Overview["companies"][number];
type Row =
  | { type: "waiting"; key: string; item: WaitingItem }
  | { type: "flag"; key: string; flag: OverviewAttention }
  | { type: "quiet"; key: string }
  | { type: "field"; key: string; field: Field }
  | { type: "card"; key: string; card: OverviewCard }
  | { type: "more"; key: string; row: NonNullable<Overview["more"]>[number] }
  | { type: "company"; key: string; company: Company };
type Section = { key: string; title: string | null; data: Row[] };

/** The website's navy project header: name, address, the company's part, and the status marks. */
function Identity({ overview }: { overview: Overview }) {
  const { project, viewer } = overview;
  const health = headerHealth(project.headerHealth);
  const party = [viewer.kind, viewer.company].filter(Boolean).join(" · ");
  return (
    <View className="rounded-card bg-brand p-inset">
      <Text className="font-mono text-[13px] uppercase leading-[18px] tracking-widest text-brand-foreground/60">Project Hub</Text>
      <Text accessibilityRole="header" className="mt-inline font-heading-heavy text-[34px] uppercase leading-[40px] text-brand-foreground">
        {project.name}
      </Text>
      {project.address ? <Text className="text-[15px] leading-[20px] text-brand-foreground/60">{project.address}</Text> : null}
      {party ? <Text className="mt-inline text-[15px] leading-[20px] text-brand-foreground/60">{party}</Text> : null}
      <View className="mt-item flex-row flex-wrap gap-stack">
        <Pill tone={project.status === "active" ? "green" : "neutral"}>{statusWords(project.status)}</Pill>
        {health ? <Pill tone={health.tone}>{health.label}</Pill> : null}
        {project.kind ? <Pill>{project.kind}</Pill> : null}
      </View>
    </View>
  );
}

const STAT_INK = { pos: "text-emerald-700 dark:text-emerald-300", neg: "text-destructive", neutral: "text-foreground" };

/** Projected margin and health for this project, with cash and order figures beneath, as on the website's Overview. */
function HealthCard({ hero }: { hero: Hero }) {
  return (
    <View className="rounded-card bg-card p-inset">
      <View className="flex-row items-center justify-between">
        <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
          Projected Margin
        </Text>
        <Pill tone={healthTone(hero.health)}>{hero.healthLabel}</Pill>
      </View>
      <View className="flex-row items-baseline gap-stack">
        <Text className="font-heading-heavy text-[40px] leading-[48px]" style={mono}>
          {hero.margin == null ? "—" : shortMoneySigned(hero.margin)}
        </Text>
        {hero.marginPct != null ? (
          <Text className="font-mono text-[15px] leading-[20px] text-muted-foreground" style={mono}>
            {signedPercent(hero.marginPct)}
          </Text>
        ) : null}
      </View>
      <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{hero.summary}</Text>
      {hero.field ? <Text className="mt-inline font-body-semibold text-[13px] leading-[18px] text-muted-foreground">{hero.field}</Text> : null}
      <View className="mt-item flex-row gap-item border-t-hairline border-border pt-item">
        {hero.stats.map((stat) => (
          <View key={stat.label} className="flex-1" accessible accessibilityLabel={`${stat.label}: ${stat.value}`}>
            <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
              {stat.label}
            </Text>
            <Text className={cn("font-mono text-[15px] leading-[20px]", STAT_INK[stat.tone as keyof typeof STAT_INK] ?? "text-foreground")} style={mono}>
              {stat.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Field Operations for this project: closed while no report needs anyone, open when one does. */
function FieldCard({ field }: { field: Field }) {
  const colors = useThemeColors();
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? field.needsAttention;
  return (
    <View className="mx-margin rounded-card bg-card">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Field Operations"
        accessibilityHint={open ? "Hides today's Field Report status" : "Shows today's Field Report status"}
        onPress={() => setChosen(!open)}
        className="min-h-[44px] rounded-card p-inset active:bg-secondary"
      >
        <View className="flex-row items-center justify-between">
          <Text className="font-heading text-[22px] leading-[28px]">Field Operations</Text>
          <SymbolView {...symbolProps(open ? "chevron.up" : "chevron.down")} size={16} tintColor={colors.mutedForeground} style={{ width: 16, height: 16 }} />
        </View>
        <Text variant="caption">Field Reports · five-day pulse</Text>
        <View className="mt-item flex-row flex-wrap gap-x-inset gap-y-stack">
          <FieldCount value={field.updates} label={field.updates === 1 ? "update" : "updates"} />
          <FieldCount value={field.hours == null ? "—" : `${field.hours} h`} label={field.hours == null ? "not reported" : "reported"} />
          <FieldCount value={field.blockers} label={field.blockers === 1 ? "blocker" : "blockers"} alert={field.blockers > 0} />
          <FieldCount value={field.materials} label={field.materials === 1 ? "material" : "materials"} />
        </View>
      </Pressable>
      {open ? (
        <View className="border-t-hairline border-border">
          <FieldProject row={field.row} showProject={false} />
        </View>
      ) : null}
    </View>
  );
}

function Skeleton() {
  return (
    <View accessibilityLabel="Loading this project" className="gap-item">
      <View className="h-[148px] rounded-card bg-muted" />
      <View className="h-[168px] rounded-card bg-muted" />
      <View className="h-[64px] rounded-card bg-muted" />
      <View className="h-[64px] rounded-card bg-muted" />
    </View>
  );
}

/** The project Overview in the website's order: header, health, what needs attention, Field Operations, the money cards, the team. */
export function ProjectScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(async () => {
    const [overview, today] = await Promise.all([
      getProjectOverview({ id, today: localDay() }),
      // What is waiting is a courtesy here; the project still opens without it.
      getToday().catch(() => null),
    ]);
    rememberMenu(id, overview.project.name, overview.menu);
    return { overview, waiting: today ? today.items.filter((item) => item.projectId === id) : [] };
  }, [id]);
  const { load, refreshing, refresh } = useLoad(
    fetcher,
    "Couldn't load this project. Check your connection.",
    "This project isn't available to your account.",
  );
  const overview = load.state === "ready" ? load.data.overview : null;
  const waiting = load.state === "ready" ? load.data.waiting : [];

  const sections: Section[] = [];
  if (overview) {
    const flags = attentionToShow(overview.attention, waiting);
    const attention: Row[] = [
      ...waitingSections(waiting)
        .flatMap((section) => section.data)
        .map((item): Row => ({ type: "waiting", key: `waiting:${item.kind}:${item.id}`, item })),
      ...flags.map((flag, index): Row => ({ type: "flag", key: `flag:${flag.key}:${index}`, flag })),
    ];
    sections.push({ key: "attention", title: "Needs attention", data: attention.length ? attention : [{ type: "quiet", key: "quiet" }] });
    if (overview.field) sections.push({ key: "field", title: null, data: [{ type: "field", key: "field", field: overview.field }] });
    if (overview.cards.length) {
      sections.push({ key: "money", title: "Financials", data: overview.cards.map((card): Row => ({ type: "card", key: `card:${card.key}`, card })) });
    }
    const more = (overview.more ?? []).filter((row) => row.key === "equipment" || row.key === "owner");
    if (more.length) sections.push({ key: "more", title: "Costs and owner", data: more.map((row): Row => ({ type: "more", key: `more:${row.key}`, row })) });
    if (overview.companies.length) {
      sections.push({
        key: "companies",
        title: "Companies on this project",
        data: overview.companies.map((company): Row => ({ type: "company", key: `company:${company.id}`, company })),
      });
    }
  }
  const waitingCount = overview ? menuBadgeTotal(overview.menu) : 0;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "Projects",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
        }}
      />
      <SectionList
        className="flex-1"
        sections={sections}
        keyExtractor={(row) => row.key}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}
        ListHeaderComponent={
          <View className="gap-item px-margin">
            {load.state === "loading" ? <Skeleton /> : null}
            {load.state === "failed" ? (
              <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
            ) : null}
            {overview ? <Identity overview={overview} /> : null}
            {overview?.notice ? (
              <View className="rounded-card bg-amber-100 p-inset dark:bg-amber-950">
                <Text className="text-[15px] leading-[20px] text-amber-900 dark:text-amber-300">{overview.notice}</Text>
              </View>
            ) : null}
            {overview?.hero ? <HealthCard hero={overview.hero} /> : null}
            {overview && overview.viewer.kind === "Supplier" ? (
              <Text className="text-muted-foreground">
                Your estimates, orders and deliveries for this project are on the website for now. The project menu below opens each page.
              </Text>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (section.title ? <SectionTitle>{section.title}</SectionTitle> : <View className="h-[32px]" />)}
        ItemSeparatorComponent={({ section }) => (section.key === "money" ? <View className="h-[12px]" /> : <RowSeparator />)}
        renderItem={({ item }) => {
          if (item.type === "waiting") return <WaitingRow item={item.item} showProject={false} />;
          if (item.type === "flag") {
            const flag = item.flag;
            const inApp = flag.opens === "invoices" || flag.screen === "orders" || flag.screen === "purchase-orders" || flag.screen === "field-reports" || flag.screen === "rfis";
            return (
              <ListRow
                title={flag.title}
                detail={flag.detail}
                opens={inApp ? "screen" : "website"}
                label={[flag.title, flag.detail, flag.value].filter(Boolean).join(", ")}
                onPress={() => {
                  if (flag.screen === "orders") router.push({ pathname: "/orders/[projectId]", params: { projectId: id } });
                  else if (flag.screen === "purchase-orders") router.push({ pathname: "/purchase-orders/[projectId]", params: { projectId: id } });
                  else if (flag.screen === "rfis") router.push({ pathname: "/rfis/[projectId]", params: { projectId: id } });
                  else if (flag.screen === "field-reports") {
                    if (flag.reportId) router.push({ pathname: "/field-report/[id]", params: { id: flag.reportId } });
                    else router.push({ pathname: "/field-reports/[projectId]", params: { projectId: id } });
                  }
                  else if (inApp) router.push({ pathname: "/invoices/[projectId]", params: { projectId: id } });
                  else void WebBrowser.openBrowserAsync(flag.url);
                }}
                trailing={
                  <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
                    {flag.value}
                  </Text>
                }
              />
            );
          }
          if (item.type === "quiet") return <Text className="px-margin text-muted-foreground">Nothing on this project needs your company right now.</Text>;
          if (item.type === "field") return <FieldCard field={item.field} />;
          if (item.type === "card") return <KpiCard card={item.card} />;
          if (item.type === "more") {
            const row = item.row;
            return (
              <ListRow
                title={row.title}
                detail={row.detail}
                opens="screen"
                label={[row.title, row.value, row.detail].join(", ")}
                onPress={() => router.push({ pathname: row.key === "owner" ? "/owner/[projectId]" : "/equipment/[projectId]", params: { projectId: id } })}
                trailing={
                  <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
                    {row.value}
                  </Text>
                }
              />
            );
          }
          const company = item.company;
          return (
            <View className="min-h-[56px] justify-center px-margin py-item">
              <Text className="font-body-semibold">{company.name}</Text>
              {company.role || company.isMine ? (
                <Text variant="caption">{[company.role, company.isMine ? "your company" : null].filter(Boolean).join(", ")}</Text>
              ) : null}
            </View>
          );
        }}
      />
      {overview ? (
        <View className="bg-background px-margin pt-stack" style={{ paddingBottom: insets.bottom + space.stack }}>
          <View style={readable}>
            <Button
              variant="accent"
              accessibilityLabel={waitingCount > 0 ? `Project menu, ${waitingCount} waiting` : "Project menu"}
              accessibilityHint="Shows every section of this project"
              onPress={() => router.push({ pathname: "/project-menu/[id]", params: { id } })}
            >
              {waitingCount > 0 ? `Project menu · ${waitingCount}` : "Project menu"}
            </Button>
          </View>
        </View>
      ) : null}
    </View>
  );
}
