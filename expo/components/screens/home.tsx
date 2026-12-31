import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";

import { FieldCount, FieldProject } from "@/components/field-operations";
import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { markPrimerMoment } from "@/lib/alerts-push";
import { getHome, getMe, getToday, listProjects, type GetHomeOutput } from "@/lib/api.gen";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { shortMoney, shortMoneySigned, signedPercent } from "@/lib/money";
import { waitingIcon } from "@/lib/project-sections";
import { healthTone, type ProjectCard } from "@/lib/projects-view";
import { initialsOf, moneyTiles, needCard, type MoneyTile } from "@/lib/today-view";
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
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

// As drawn: two cards, with "See all" for the rest.
const NEEDS_SHOWN = 2;
const PROJECTS_SHOWN = 5;

// Cards set aside with "Later" stay out of the short list until the app is opened again; "See all" still has them.
const later = new Set<string>();

/** The day and the way to the person's account. */
function TodayHeader({ initials }: { initials: string }) {
  const router = useRouter();
  return (
    <View className="flex-row items-center justify-between gap-item">
      <View className="flex-1">
        <Text className="font-body-semibold text-[13.5px] leading-[18px] text-muted-foreground">{dayWords.format(new Date())}</Text>
        <Text accessibilityRole="header" className="font-heading text-[34px] uppercase leading-[38px]">
          Today
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Account"
        onPress={() => router.navigate("/account")}
        className="h-[44px] w-[44px] items-center justify-center rounded-full bg-brand active:opacity-80 dark:bg-card"
      >
        <Text className="font-body-semibold text-accent">{initials}</Text>
      </Pressable>
    </View>
  );
}

/** One thing waiting on the company, as drawn: what to do, where, how much, and both buttons on the card. */
function NeedCard({ item, onLater }: { item: WaitingItem; onLater: () => void }) {
  const router = useRouter();
  const colors = useThemeColors();
  const card = needCard(item);
  const amount = item.amount == null ? null : money.format(item.amount);
  const picture = waitingIcon(item.kind);
  const open = (act?: "approve") => {
    if (item.kind === "order") router.push({ pathname: "/order/[id]", params: act ? { id: item.id, act } : { id: item.id } });
    else if (item.kind === "invoice") router.push({ pathname: "/invoice/[id]", params: { id: item.id } });
    else if (item.kind === "field_report") router.push({ pathname: "/field-report/[id]", params: { id: item.id } });
    else if (item.kind === "invite") router.push({ pathname: "/invitation/[projectId]", params: { projectId: item.projectId } });
    else void WebBrowser.openBrowserAsync(item.url);
  };
  return (
    <View className="mx-margin rounded-card bg-card p-inset">
      <View className="flex-row items-start gap-item">
        <View className={cn("h-[44px] w-[44px] items-center justify-center rounded-[13px]", card.tone === "good" ? "bg-emerald-100 dark:bg-emerald-950" : "bg-amber-100 dark:bg-amber-950")}>
          <SymbolView
            {...symbolProps(picture.sf, { android: picture.android })}
            size={22}
            tintColor={card.tone === "good" ? colors.good : colors.warn}
            style={{ width: 22, height: 22 }}
          />
        </View>
        <View className="flex-1">
          <Text className="font-body-semibold text-[16px] leading-[20px]" numberOfLines={2}>
            {card.title}
          </Text>
          {card.detail ? (
            <Text className="mt-[2px] text-[13.5px] leading-[18px] text-muted-foreground" numberOfLines={2}>
              {card.detail}
            </Text>
          ) : null}
        </View>
        {amount ? (
          <Text className="font-mono text-[16px] leading-[20px]" style={mono}>
            {amount}
          </Text>
        ) : null}
      </View>
      <View className="mt-[14px] flex-row gap-stack">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${card.second}, ${card.title}`}
          onPress={() => (card.second === "Later" ? onLater() : open())}
          className="min-h-[44px] items-center justify-center rounded-[14px] bg-secondary active:opacity-70"
          style={{ flex: 1 }}
        >
          <Text className="font-body-semibold text-[15px] leading-[20px]">{card.second}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${card.primary}, ${card.title}`}
          onPress={() => open(card.primary === "Approve" ? "approve" : undefined)}
          className="min-h-[44px] items-center justify-center rounded-[14px] bg-accent active:opacity-80"
          style={{ flex: 1.4 }}
        >
          <Text className="font-body-semibold text-[15px] leading-[20px] text-accent-foreground">{card.primary}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const TILE_INK = { good: "text-emerald-700 dark:text-emerald-300", warn: "text-amber-800 dark:text-amber-300", sub: "text-muted-foreground" };

/** The three amounts people ask about first, as tiles swiped sideways. */
function MoneyTiles({ tiles }: { tiles: MoneyTile[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.margin, gap: 10 }}>
      {tiles.map((tile) => (
        <View key={tile.label} className="min-w-[150px] rounded-card bg-card px-inset py-[14px]" accessible accessibilityLabel={`${tile.label}: ${tile.value}, ${tile.note}`}>
          <Text className="font-body-semibold text-[11px] uppercase leading-[14px] tracking-wider text-muted-foreground">{tile.label}</Text>
          <Text className="mt-[6px] font-mono text-[22px] leading-[28px]" style={mono}>
            {tile.value}
          </Text>
          <Text className={cn("mt-inline font-body-semibold text-[12.5px] leading-[16px]", TILE_INK[tile.tone])}>{tile.note}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

/** A running project as drawn: its mark, name, standing, what is left to bill and how far billing has come. */
function ProjectRow({ project }: { project: ProjectCard }) {
  const router = useRouter();
  const cash = project.money ?? null;
  const detail = [project.place, cash ? `${money.format(cash.unbilled)} unbilled` : null].filter(Boolean).join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[project.name, cash?.healthLabel, detail].filter(Boolean).join(", ")}
      accessibilityHint="Opens the project"
      onPress={() => router.push({ pathname: "/project/[id]", params: { id: project.id } })}
      className="min-h-[64px] flex-row items-center gap-item px-margin py-[14px] active:opacity-70"
    >
      <View className="h-[44px] w-[44px] items-center justify-center rounded-[13px] bg-brand dark:bg-card">
        <Text className="font-heading text-[18px] leading-[22px] text-accent">{project.name.trim().slice(0, 2).trim().toUpperCase()}</Text>
      </View>
      <View className="flex-1">
        <View className="flex-row items-center justify-between gap-stack">
          <Text className="flex-1 font-body-semibold text-[16px] leading-[20px]" numberOfLines={1}>
            {project.name}
          </Text>
          {cash ? <Pill tone={healthTone(cash.health)}>{cash.healthLabel}</Pill> : null}
        </View>
        {detail ? (
          <Text className="mb-stack mt-[2px] text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
            {detail}
          </Text>
        ) : null}
        {cash?.progressPct != null ? (
          <View className="h-[8px] overflow-hidden rounded-full bg-secondary">
            <View className="h-[8px] rounded-full bg-accent" style={{ width: `${cash.progressPct}%` }} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const ROW_INK = { pos: "text-emerald-700 dark:text-emerald-300", neg: "text-destructive", neutral: "text-foreground", muted: "text-muted-foreground" };

/** The portfolio margin and the lines behind it, below the drawn part of the screen. */
function Portfolio({ overview }: { overview: Overview }) {
  const [open, setOpen] = useState(false);
  return (
    <View className="mx-margin rounded-card bg-card">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${overview.marginLabel}: ${overview.margin == null ? "not known" : shortMoneySigned(overview.margin)}`}
        accessibilityHint={open ? "Hides the breakdown" : "Shows the breakdown"}
        onPress={() => setOpen((value) => !value)}
        className="min-h-[44px] rounded-card p-inset active:bg-secondary"
      >
        <View className="flex-row items-center justify-between gap-item">
          <Text className="flex-1 font-body-semibold text-[11px] uppercase leading-[14px] tracking-wider text-muted-foreground">{overview.marginLabel}</Text>
          <Pill tone={healthTone(overview.health)}>{overview.healthLabel}</Pill>
          <Chevron open={open} />
        </View>
        <View className="mt-[6px] flex-row items-baseline gap-stack">
          <Text className="font-mono text-[22px] leading-[28px]" style={mono}>
            {overview.margin == null ? "—" : shortMoneySigned(overview.margin)}
          </Text>
          {overview.marginPct != null ? <Text className="font-heading text-[18px] leading-[22px] text-amber-800 dark:text-accent">{signedPercent(overview.marginPct)}</Text> : null}
        </View>
        <Text className="mt-inline text-[13px] leading-[18px] text-muted-foreground">{overview.summary}</Text>
      </Pressable>
      {open ? (
        <View className="gap-inset border-t-hairline border-border p-inset">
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

function Label({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View className="flex-row items-center justify-between px-margin">
      <Text className="font-body-semibold text-[12px] uppercase leading-[16px] tracking-wider text-muted-foreground">{children}</Text>
      {right}
    </View>
  );
}

/** Today as drawn: what needs the company with both buttons on each card, then money, then the running projects. */
export function HomeScreen() {
  const padding = useTabScreenPadding();
  const colors = useThemeColors();
  const router = useRouter();
  const [all, setAll] = useState(false);
  const [, setLaterCount] = useState(0);
  const fetchHome = useCallback(() => getHome({ today: localDay() }), []);
  const home = useLoad(fetchHome, "Couldn't load your dashboard. Check your connection.");
  const today = useLoad(getToday, "Couldn't load what's waiting on you. Check your connection.");
  // The initials and the project rows are a courtesy: the screen opens without them.
  const fetchSide = useCallback(async () => {
    const [me, list] = await Promise.all([getMe().catch(() => null), listProjects().catch(() => null)]);
    return { name: me?.fullName ?? null, projects: list?.projects ?? [] };
  }, []);
  const side = useLoad(fetchSide, "");
  const todayReady = today.load.state === "ready";
  useEffect(() => {
    // Once what is waiting has shown, offering lock-screen alerts explains itself.
    if (todayReady) markPrimerMoment();
  }, [todayReady]);
  const data = home.load.state === "ready" ? home.load.data : null;
  const extra = side.load.state === "ready" ? side.load.data : null;
  const running = (extra?.projects ?? []).filter((project) => project.status === "active");
  // Money first, then pricing, then the field: the order people work in.
  const items = today.load.state === "ready" ? waitingSections(today.load.data.items).flatMap((section) => section.data) : [];
  const shown = all ? items : items.filter((item) => !later.has(`${item.kind}:${item.id}`)).slice(0, NEEDS_SHOWN);
  const tiles = data?.overview ? moneyTiles(data.overview.ledger, running) : [];
  const refreshAll = () => {
    void home.refresh("pull");
    void today.refresh("pull");
    void side.refresh("quiet");
  };

  return (
    <FlatList
      className="flex-1 bg-background"
      data={shown}
      keyExtractor={(item) => `${item.kind}:${item.id}`}
      refreshControl={<RefreshControl refreshing={home.refreshing || today.refreshing} onRefresh={refreshAll} tintColor={colors.mutedForeground} />}
      contentContainerStyle={[readable, padding]}
      ListHeaderComponent={
        <View className="pb-[10px]">
          <View className="px-margin pb-margin">
            <TodayHeader initials={initialsOf(extra?.name ?? data?.firstName ?? null)} />
          </View>
          <Label
            right={
              items.length > shown.length || all ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={all ? "Show fewer" : `See all ${items.length} waiting on you`}
                  hitSlop={14}
                  onPress={() => setAll((value) => !value)}
                  className="active:opacity-60"
                >
                  <Text className="font-body-semibold text-[13.5px] leading-[18px] text-muted-foreground">{all ? "Show fewer" : "See all"}</Text>
                </Pressable>
              ) : undefined
            }
          >
            {items.length > 0 ? `Needs you · ${items.length}` : "Needs you"}
          </Label>
          <View className="px-margin">
            {today.load.state === "loading" ? <ListSkeleton label="Loading what's waiting on you" /> : null}
            {today.load.state === "failed" ? (
              <LoadFailed message={today.load.message} onRetry={today.load.canRetry ? () => void today.refresh("first") : undefined} />
            ) : null}
            {today.load.state === "ready" && items.length === 0 ? (
              <Text className="mt-stack text-muted-foreground">
                Nothing right now. Invoices, orders, Field Reports and project invitations show up here when they need your company.
              </Text>
            ) : null}
            {today.load.state === "ready" && items.length > 0 && shown.length === 0 ? (
              <Text className="mt-stack text-muted-foreground">Everything waiting is set aside for later. See all brings it back.</Text>
            ) : null}
          </View>
        </View>
      }
      ItemSeparatorComponent={() => <View className="h-[12px]" />}
      renderItem={({ item }) => (
        <NeedCard
          item={item}
          onLater={() => {
            later.add(`${item.kind}:${item.id}`);
            setLaterCount((count) => count + 1);
          }}
        />
      )}
      ListFooterComponent={
        <View className="pt-margin">
          {home.load.state === "loading" ? <View accessibilityLabel="Loading your dashboard" className="mx-margin h-[104px] rounded-card bg-muted" /> : null}
          {home.load.state === "failed" ? (
            <View className="px-margin">
              <LoadFailed message={home.load.message} onRetry={home.load.canRetry ? () => void home.refresh("first") : undefined} />
            </View>
          ) : null}
          {tiles.length > 0 ? (
            <View className="gap-[10px]">
              <Label>Money</Label>
              <MoneyTiles tiles={tiles} />
            </View>
          ) : null}
          {running.length > 0 ? (
            <View className="pt-[18px]">
              <Label
                right={
                  running.length > PROJECTS_SHOWN ? (
                    <Pressable accessibilityRole="button" accessibilityLabel="See all projects" hitSlop={14} onPress={() => router.navigate("/projects")} className="active:opacity-60">
                      <Text className="font-body-semibold text-[13.5px] leading-[18px] text-muted-foreground">See all</Text>
                    </Pressable>
                  ) : undefined
                }
              >
                Projects
              </Label>
              {running.slice(0, PROJECTS_SHOWN).map((project) => (
                <ProjectRow key={project.id} project={project} />
              ))}
            </View>
          ) : null}
          <View className="gap-item pt-margin">
            {data?.overview ? <Portfolio overview={data.overview} /> : null}
            {data?.fieldOperations ? (
              <View className="px-margin">
                <FieldOperations field={data.fieldOperations} />
              </View>
            ) : null}
          </View>
        </View>
      }
    />
  );
}
