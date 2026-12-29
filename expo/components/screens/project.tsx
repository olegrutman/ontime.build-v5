import { Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FieldCount, FieldProject } from "@/components/field-operations";
import { KpiCard } from "@/components/kpi-card";
import { AppTabBar } from "@/components/app-tab-bar";
import { LoadFailed, RowSeparator, SectionTitle } from "@/components/screen-parts";
import { Text } from "@/components/ui/Text";
import { getProjectOverview, getToday } from "@/lib/api.gen";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { projectBanners, bandStats, type ProjectBanner } from "@/lib/project-band";
import { attentionToShow, rememberMenu, type Overview, type OverviewAttention, type OverviewCard } from "@/lib/project-overview";
import { openSection, sectionGroups, sectionIcon, sectionInApp, sectionNote } from "@/lib/project-sections";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";
import type { WaitingItem } from "@/lib/waiting";

const mono = { fontVariant: ["tabular-nums" as const] };

type Field = NonNullable<Overview["field"]>;
type Company = Overview["companies"][number];
type Row =
  | { type: "banner"; key: string; banner: ProjectBanner }
  | { type: "sections"; key: string; menu: Overview["menu"]; more: NonNullable<Overview["more"]> }
  | { type: "field"; key: string; field: Field }
  | { type: "card"; key: string; card: OverviewCard }
  | { type: "company"; key: string; company: Company };
type Section = { key: string; title: string | null; data: Row[] };

const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** The navy band as drawn: the way back, the name and place, billed of contract with its bar, and three figures. */
function Band({ overview, top, onMenu }: { overview: Overview; top: number; onMenu: () => void }) {
  const router = useRouter();
  const colors = useThemeColors();
  const { project, viewer, hero } = overview;
  const billing = hero?.billing ?? null;
  const place = [project.address, viewer.company].filter(Boolean).join(" · ");
  const stats = bandStats(hero);
  return (
    <View className="rounded-b-[28px] bg-brand pb-[22px] dark:bg-card" style={{ paddingTop: top + space.stack }}>
      <View className="flex-row items-center justify-between px-margin">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Projects"
          hitSlop={8}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/projects"))}
          className="min-h-[44px] flex-row items-center gap-inline active:opacity-60"
        >
          <SymbolView {...symbolProps("chevron.left")} size={22} tintColor={colors.brandForeground} style={{ width: 22, height: 22, opacity: 0.85 }} />
          <Text className="font-body-semibold text-[15px] leading-[20px] text-brand-foreground/85">Projects</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Project menu" hitSlop={8} onPress={onMenu} className="min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60">
          <SymbolView {...symbolProps("ellipsis")} size={24} tintColor={colors.brandForeground} style={{ width: 24, height: 24 }} />
        </Pressable>
      </View>
      <View className="mt-[6px] px-margin">
        <Text accessibilityRole="header" className="font-heading text-[32px] uppercase leading-[34px] text-brand-foreground">
          {project.name}
        </Text>
        {place ? (
          <View className="mt-inline flex-row items-center gap-[6px]">
            <SymbolView {...symbolProps("mappin.and.ellipse", { android: "location_on" })} size={14} tintColor={colors.brandForeground} style={{ width: 14, height: 14, opacity: 0.75 }} />
            <Text className="flex-1 text-[13.5px] leading-[18px] text-brand-foreground/75" numberOfLines={2}>
              {place}
            </Text>
          </View>
        ) : null}
        {billing ? (
          <View accessible accessibilityLabel={`Billed ${whole.format(billing.billed)} of ${whole.format(billing.contract)}, ${billing.pct} percent`}>
            <View className="mt-[18px] flex-row items-end justify-between gap-item">
              <View className="flex-1">
                <Text className="font-body-semibold text-[11.5px] uppercase leading-[16px] tracking-wider text-brand-foreground/65">Billed of contract</Text>
                <View className="mt-[2px] flex-row flex-wrap items-baseline gap-stack">
                  <Text className="font-mono text-[28px] leading-[34px] text-brand-foreground" style={mono}>
                    {whole.format(billing.billed)}
                  </Text>
                  <Text className="font-mono text-[15px] leading-[20px] text-brand-foreground/60" style={mono}>
                    {`/ ${whole.format(billing.contract)}`}
                  </Text>
                </View>
              </View>
              <Text className="font-heading text-[26px] leading-[32px] text-accent">{`${billing.pct}%`}</Text>
            </View>
            <View className="mt-[10px] h-[8px] overflow-hidden rounded-full bg-white/15">
              <View className="h-[8px] rounded-full bg-accent" style={{ width: `${billing.pct}%` }} />
            </View>
          </View>
        ) : null}
        {stats.length > 0 ? (
          <View className="mt-inset flex-row">
            {stats.map((stat) => (
              <View key={stat.label} className="flex-1" accessible accessibilityLabel={`${stat.label}: ${stat.value}`}>
                <Text className="font-body-semibold text-[11px] uppercase leading-[14px] tracking-wider text-brand-foreground/60">{stat.label}</Text>
                <Text className="mt-[3px] font-mono text-[16px] leading-[20px] text-brand-foreground" style={mono}>
                  {stat.value}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** One thing that needs the company, as the drawn amber strip. */
function Banner({ text, onPress }: { text: string; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      onPress={onPress}
      className="mx-margin min-h-[44px] flex-row items-center gap-item rounded-card bg-amber-100 px-[14px] py-item active:opacity-80 dark:bg-amber-950"
    >
      <SymbolView {...symbolProps("exclamationmark.triangle")} size={20} tintColor={colors.warn} style={{ width: 20, height: 20 }} />
      <Text className="flex-1 font-body-semibold text-[14px] leading-[18px] text-amber-900 dark:text-amber-300">{text}</Text>
      <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={colors.warn} style={{ width: 18, height: 18 }} />
    </Pressable>
  );
}

/** One project section as the drawn tile: its picture, a dot when something waits, its name and one line. */
function Tile({ title, note, waiting, picture, label, hint, link, onPress }: {
  title: string;
  note: string | null;
  waiting: boolean;
  picture: { sf: Parameters<typeof symbolProps>[0]; android: NonNullable<Parameters<typeof symbolProps>[1]>["android"] };
  label: string;
  hint?: string | undefined;
  link?: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole={link ? "link" : "button"}
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      className="min-h-[108px] rounded-card bg-card p-[14px] active:bg-secondary"
      style={{ width: "48%" }}
    >
      <View className="flex-row items-center justify-between">
        <View className="h-[38px] w-[38px] items-center justify-center rounded-[11px] bg-secondary">
          <SymbolView {...symbolProps(picture.sf, { android: picture.android })} size={20} tintColor={colors.foreground} style={{ width: 20, height: 20 }} />
        </View>
        {waiting ? <View className="h-[9px] w-[9px] rounded-full" style={{ backgroundColor: colors.warn }} /> : null}
      </View>
      <Text className="mt-[10px] font-body-semibold text-[15px] leading-[20px]" numberOfLines={2}>
        {title}
      </Text>
      {note ? (
        <Text className={cn("mt-[2px] text-[13px] leading-[18px]", waiting ? "font-body-semibold text-amber-800 dark:text-amber-300" : "text-muted-foreground")} numberOfLines={2}>
          {note}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Every section of the project as one grid of tiles, with the company's own cost screens at the end. */
function Sections({ menu, more, projectId }: { menu: Overview["menu"]; more: NonNullable<Overview["more"]>; projectId: string }) {
  const router = useRouter();
  const items = menu.flatMap((group) => group.items);
  return (
    <View className="flex-row flex-wrap justify-between gap-y-item px-margin">
      {items.map((item) => {
        const inApp = sectionInApp(item);
        return (
          <Tile
            key={item.key}
            title={item.label}
            note={sectionNote(item)}
            waiting={item.badge > 0}
            picture={sectionIcon(item.key)}
            label={item.badge > 0 ? `${item.label}, ${item.badge} waiting` : item.label}
            hint={inApp ? undefined : "Opens on the Ontime website"}
            link={!inApp}
            onPress={() => {
              if (!openSection(router, projectId, item)) void WebBrowser.openBrowserAsync(item.url);
            }}
          />
        );
      })}
      {more.map((row) => (
        <Tile
          key={row.key}
          title={row.title}
          note={row.value}
          waiting={false}
          picture={row.key === "owner" ? { sf: "dollarsign.circle", android: "paid" } : { sf: "wrench.and.screwdriver", android: "build" }}
          label={[row.title, row.value, row.detail].join(", ")}
          onPress={() => router.push({ pathname: row.key === "owner" ? "/owner/[projectId]" : "/equipment/[projectId]", params: { projectId } })}
        />
      ))}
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
      <View className="h-[220px] rounded-card bg-muted" />
      <View className="flex-row justify-between">
        <View className="h-[108px] rounded-card bg-muted" style={{ width: "48%" }} />
        <View className="h-[108px] rounded-card bg-muted" style={{ width: "48%" }} />
      </View>
      <View className="flex-row justify-between">
        <View className="h-[108px] rounded-card bg-muted" style={{ width: "48%" }} />
        <View className="h-[108px] rounded-card bg-muted" style={{ width: "48%" }} />
      </View>
    </View>
  );
}

/** The project Overview in the website's order: header, health, what needs attention, Field Operations, the money cards, the team. */
export function ProjectScreen({ id }: { id: string }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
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

  const openFlag = (flag: OverviewAttention) => {
    if (flag.screen === "orders") router.push({ pathname: "/orders/[projectId]", params: { projectId: id } });
    else if (flag.screen === "purchase-orders") router.push({ pathname: "/purchase-orders/[projectId]", params: { projectId: id } });
    else if (flag.screen === "rfis") router.push({ pathname: "/rfis/[projectId]", params: { projectId: id } });
    else if (flag.screen === "field-reports") {
      if (flag.reportId) router.push({ pathname: "/field-report/[id]", params: { id: flag.reportId } });
      else router.push({ pathname: "/field-reports/[projectId]", params: { projectId: id } });
    } else if (flag.opens === "invoices") router.push({ pathname: "/invoices/[projectId]", params: { projectId: id } });
    else void WebBrowser.openBrowserAsync(flag.url);
  };
  const openBanner = (banner: ProjectBanner) => {
    if (banner.flag) return openFlag(banner.flag);
    const first = banner.items[0];
    if (!first) return;
    if (banner.items.length > 1 && first.kind === "order") router.push({ pathname: "/orders/[projectId]", params: { projectId: id } });
    else if (banner.items.length > 1 && first.kind === "invoice") router.push({ pathname: "/invoices/[projectId]", params: { projectId: id } });
    else if (banner.items.length > 1 && first.kind === "field_report") router.push({ pathname: "/field-reports/[projectId]", params: { projectId: id } });
    else if (first.kind === "order") router.push({ pathname: "/order/[id]", params: { id: first.id } });
    else if (first.kind === "invoice") router.push({ pathname: "/invoice/[id]", params: { id: first.id } });
    else if (first.kind === "field_report") router.push({ pathname: "/field-report/[id]", params: { id: first.id } });
    else if (first.kind === "invite") router.push({ pathname: "/invitation/[projectId]", params: { projectId: id } });
    else void WebBrowser.openBrowserAsync(first.url);
  };

  const sections: Section[] = [];
  if (overview) {
    const banners = projectBanners(waiting, attentionToShow(overview.attention, waiting), overview.project.workOrders);
    if (banners.length) sections.push({ key: "attention", title: null, data: banners.map((banner): Row => ({ type: "banner", key: banner.key, banner })) });
    const groups = sectionGroups(overview.menu);
    const more = (overview.more ?? []).filter((row) => row.key === "equipment" || row.key === "owner");
    if (groups.length || more.length) sections.push({ key: "sections", title: null, data: [{ type: "sections", key: "sections", menu: groups, more }] });
    if (overview.field) sections.push({ key: "field", title: null, data: [{ type: "field", key: "field", field: overview.field }] });
    if (overview.cards.length) {
      sections.push({ key: "money", title: "Financials", data: overview.cards.map((card): Row => ({ type: "card", key: `card:${card.key}`, card })) });
    }
    if (overview.companies.length) {
      sections.push({
        key: "companies",
        title: "Companies on this project",
        data: overview.companies.map((company): Row => ({ type: "company", key: `company:${company.id}`, company })),
      });
    }
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: false, statusBarStyle: overview ? "light" : "auto" }} />
      <SectionList
        className="flex-1"
        sections={sections}
        keyExtractor={(row) => row.key}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingBottom: space.group }]}
        ListHeaderComponent={
          <View>
            {overview ? (
              <Band overview={overview} top={insets.top} onMenu={() => router.push({ pathname: "/project-menu/[id]", params: { id } })} />
            ) : (
              <View style={{ paddingTop: insets.top + space.stack }} className="px-margin">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back to Projects"
                  onPress={() => (router.canGoBack() ? router.back() : router.replace("/projects"))}
                  className="min-h-[44px] flex-row items-center gap-inline active:opacity-60"
                >
                  <SymbolView {...symbolProps("chevron.left")} size={22} tintColor={colors.mutedForeground} style={{ width: 22, height: 22 }} />
                  <Text className="font-body-semibold text-[15px] leading-[20px] text-muted-foreground">Projects</Text>
                </Pressable>
              </View>
            )}
            <View className="gap-item px-margin">
              {load.state === "loading" ? <Skeleton /> : null}
              {load.state === "failed" ? (
                <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
              ) : null}
              {overview?.notice ? (
                <View className="mt-inset rounded-card bg-amber-100 p-inset dark:bg-amber-950">
                  <Text className="text-[15px] leading-[20px] text-amber-900 dark:text-amber-300">{overview.notice}</Text>
                </View>
              ) : null}
              {overview && overview.viewer.kind === "Supplier" ? (
                <Text className="mt-inset text-muted-foreground">
                  Your estimates, orders and deliveries for this project are on the website for now. The tiles below open each page.
                </Text>
              ) : null}
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => (section.title ? <SectionTitle>{section.title}</SectionTitle> : <View className={section.key === "sections" ? "h-[14px]" : "h-[16px]"} />)}
        ItemSeparatorComponent={({ section }) => (section.key === "companies" ? <RowSeparator /> : <View className="h-[12px]" />)}
        renderItem={({ item }) => {
          if (item.type === "banner") return <Banner text={item.banner.text} onPress={() => openBanner(item.banner)} />;
          if (item.type === "sections") return <Sections menu={item.menu} more={item.more} projectId={id} />;
          if (item.type === "field") return <FieldCard field={item.field} />;
          if (item.type === "card") return <KpiCard card={item.card} />;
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
      {/* As drawn: the bottom bar stays under the project, with Projects lit and the create button on this project. */}
      <AppTabBar active="projects" projectId={id} />
    </View>
  );
}
