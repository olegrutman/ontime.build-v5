import { Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppTabBar } from "@/components/app-tab-bar";
import { DrawnRow, FilterChips, GroupTitle, ListTop, SearchBox } from "@/components/drawn-list";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listProjectPurchaseOrders, type ListProjectPurchaseOrdersOutput } from "@/lib/api.gen";
import { groupRows, markTone, PURCHASE_ORDER_GROUPS, purchaseOrderGroup, WAITING } from "@/lib/drawn-list";
import { readable } from "@/lib/layout";
import { formatMoney } from "@/lib/order-review";
import { sectionIcon } from "@/lib/project-sections";
import { filterPurchaseOrders, itemCount, startingGroup, statusTone } from "@/lib/purchase-orders";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };
const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
// A dash stands for money another company manages, as on the website.
const money = (value: number | null) => (value == null ? "—" : whole.format(value));

/** The website's delivery summary: received against committed, then its four tiles and what is waiting. */
function MoneySummary({ data }: { data: ListProjectPurchaseOrdersOutput }) {
  const hero = data.hero;
  if (!hero) return null;
  return (
    <View className="gap-item pt-item">
      <View className="mx-margin rounded-card bg-brand p-inset">
        <Text className="font-body-semibold text-[13px] uppercase leading-[18px] tracking-wide text-accent">{hero.label}</Text>
        <Text className="mt-inline font-mono text-[34px] leading-[42px] text-brand-foreground" style={mono} numberOfLines={1} adjustsFontSizeToFit>
          {money(hero.received)}
        </Text>
        <Text className="text-[15px] leading-[20px] text-brand-foreground/60">of {money(hero.committed)} committed</Text>
        <View className="mt-item h-[8px] overflow-hidden rounded-full bg-brand-foreground/15">
          <View className="h-[8px] rounded-full bg-emerald-500" style={{ width: `${Math.max(0, Math.min(100, hero.receivedPercent))}%` }} />
        </View>
        <Text className="mt-stack text-[13px] uppercase leading-[18px] text-brand-foreground/60">{hero.caption}</Text>
        <View className="mt-item flex-row items-end gap-item">
          {[
            { label: "Awaiting delivery", value: money(hero.inTransit), late: false },
            { label: "Late", value: money(hero.late), late: true },
            { label: "Open POs", value: String(hero.open), late: false },
          ].map((figure) => (
            <View key={figure.label} className="flex-1">
              <Text numberOfLines={2} className={cn("text-[13px] uppercase leading-[18px]", figure.late ? "text-accent" : "text-brand-foreground/60")}>
                {figure.label}
              </Text>
              <Text numberOfLines={1} className={cn("font-mono text-[17px] leading-[22px]", figure.late ? "text-accent" : "text-brand-foreground")} style={mono}>
                {figure.value}
              </Text>
            </View>
          ))}
        </View>
      </View>
      <View className="flex-row flex-wrap gap-stack px-margin">
        {data.tiles.map((tile) => (
          <View key={tile.label} className="min-w-[45%] flex-1 rounded-card bg-card p-item">
            <Text variant="caption" className="font-body-semibold uppercase tracking-wide" numberOfLines={1}>
              {tile.label}
            </Text>
            <Text
              className={cn(
                "mt-inline font-mono text-[17px] leading-[22px]",
                tile.tone === "received" ? "text-emerald-700 dark:text-emerald-300" : tile.tone === "alert" ? "text-amber-800 dark:text-amber-300" : "text-foreground",
              )}
              style={mono}
            >
              {money(tile.value)}
            </Text>
            <Text variant="caption" numberOfLines={2}>
              {tile.sub}
            </Text>
          </View>
        ))}
      </View>
      {data.needsAction ? (
        <View className="mx-margin flex-row items-center gap-item rounded-card bg-amber-100 p-item dark:bg-amber-950">
          <Text className="flex-1 font-body-semibold text-[15px] leading-[20px] text-amber-900 dark:text-amber-300">{data.needsAction.text}</Text>
          <Text className="font-mono text-[15px] leading-[20px] text-amber-900 dark:text-amber-300" style={mono}>
            {money(data.needsAction.total)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** A project's purchase orders as drawn: search and filters on top, what waits on the company grouped first, the delivery summary at the end, the bottom bar beneath. */
export function ProjectPurchaseOrdersScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listProjectPurchaseOrders({ id: projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the purchase orders. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [query, setQuery] = useState("");
  const [pickedGroup, setPickedGroup] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const orders = data?.orders ?? [];
  const group = pickedGroup ?? startingGroup(data?.groups ?? []);
  const shown = filterPurchaseOrders(orders, group, filter, query);
  const sections = groupRows(shown, PURCHASE_ORDER_GROUPS, purchaseOrderGroup);
  const icon = sectionIcon("purchase-orders");

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: false }} />
      <SectionList
        className="flex-1 bg-background"
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: insets.top + space.stack, paddingBottom: space.group }]}
        ListHeaderComponent={
          <View>
            <View className="px-margin">
              <ListTop projectId={projectId} projectName={data?.project.name ?? null} title="Purchase Orders" />
              {data?.note ? <Text variant="caption" className="mt-stack">{data.note}</Text> : null}
              {load.state === "loading" ? <ListSkeleton label="Loading the purchase orders" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
              {data && orders.length === 0 ? (
                <View className="mt-group gap-item">
                  <Text className="text-muted-foreground">
                    No purchase orders on this project yet. {data.create ? "Start the first one with the amber + button below." : "They show up here as soon as one is created."}
                  </Text>
                  {data.create ? undefined : (
                    <Button variant="tinted" onPress={() => void WebBrowser.openBrowserAsync(data.url)}>
                      Open on the website
                    </Button>
                  )}
                </View>
              ) : null}
            </View>
            {data && orders.length > 0 ? <SearchBox value={query} onChange={setQuery} placeholder="Search by number or supplier" label="Search purchase orders" /> : null}
            {data && orders.length > 0 && data.groups.length > 0 ? <FilterChips label="Whose purchase orders" tabs={data.groups} chosen={group} onPick={setPickedGroup} /> : null}
            {data && orders.length > 0 ? <FilterChips label="Status" tabs={data.filters} chosen={filter} onPick={setFilter} /> : null}
            {orders.length > 0 && shown.length === 0 ? (
              <View className="gap-item px-margin pt-margin">
                <Text className="text-muted-foreground">{query.trim() ? `Nothing here matches "${query.trim()}".` : "Nothing in this view."}</Text>
                {query.trim() || filter !== "all" ? (
                  <Button
                    variant="tinted"
                    onPress={() => {
                      setQuery("");
                      setFilter("all");
                    }}
                  >
                    Show every status
                  </Button>
                ) : null}
              </View>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => <GroupTitle title={section.title} count={section.data.length} waiting={section.key === WAITING} />}
        renderItem={({ item, index, section }) => {
          const total = item.total == null ? null : formatMoney(item.total);
          return (
            <DrawnRow
              icon={icon}
              title={item.supplier ?? "No supplier yet"}
              detail={[item.number, itemCount(item.itemCount)].join(" · ")}
              value={total ?? (item.priceHidden ? "—" : null)}
              mark={item.status}
              tone={markTone(item.yourMove, statusTone(item.status))}
              first={index === 0}
              last={index === section.data.length - 1}
              label={[item.supplier ?? "No supplier yet", item.number, item.status, total, item.yourMove ? "Waiting on you" : null].filter(Boolean).join(", ")}
              hint="Opens the purchase order"
              onPress={() => router.push({ pathname: "/purchase-order/[id]", params: { id: item.id } })}
            />
          );
        }}
        ListFooterComponent={data ? <View className="pt-margin"><MoneySummary data={data} /></View> : undefined}
      />
      <AppTabBar active="projects" projectId={projectId} />
    </KeyboardAvoidingView>
  );
}
