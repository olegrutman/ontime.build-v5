import { Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Pill } from "@/components/pill";
import { PoMeter } from "@/components/po-meter";
import { ListSkeleton, LoadFailed, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { listProjectPurchaseOrders, type ListProjectPurchaseOrdersOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { formatMoney } from "@/lib/order-review";
import { filterPurchaseOrders, itemCount, type PurchaseOrderRow, shortDay, startingGroup, statusTone } from "@/lib/purchase-orders";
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

/** One purchase order as the website's card: number and marks, supplier, where it came from, its total and its stage. */
function PurchaseOrderCard({ order, onPress }: { order: PurchaseOrderRow; onPress: () => void }) {
  const total = order.total == null ? null : formatMoney(order.total);
  const estimate = order.estimate;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[order.number, order.supplier, order.status, total, order.yourMove ? "Your move" : null].filter(Boolean).join(", ")}
      accessibilityHint="Opens the purchase order"
      onPress={onPress}
      className="mx-margin gap-stack rounded-card bg-card p-inset active:bg-secondary"
    >
      <View className="flex-row flex-wrap items-center gap-inline">
        <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
          {order.number}
        </Text>
        <Pill tone={statusTone(order.status)}>{order.status}</Pill>
        {order.yourMove ? <Pill tone="amber">Your move</Pill> : null}
        {order.invoiced ? <Pill tone="green">Invoiced</Pill> : null}
        {order.supplierRaised ? <Pill>Supplier raised</Pill> : null}
      </View>
      <Text className="font-body-semibold" numberOfLines={2}>
        {order.supplier ?? "No supplier yet"}
      </Text>
      <Text variant="caption" numberOfLines={1}>
        {[itemCount(order.itemCount), shortDay(order.createdAt, true)].join(" · ")}
      </Text>
      {estimate ? (
        <Text variant="caption" numberOfLines={2}>
          {[
            `From estimate${estimate.pack ? ` · ${estimate.pack}` : ""}`,
            estimate.estimated == null ? null : `Est ${whole.format(estimate.estimated)}`,
            estimate.difference ? `${estimate.difference > 0 ? "+" : "−"}${whole.format(Math.abs(estimate.difference))}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      ) : null}
      {total ? (
        <Text className="font-mono text-[17px] leading-[22px]" style={mono}>
          {total}
        </Text>
      ) : order.priceHidden ? (
        <Text variant="caption">Pricing managed by another party</Text>
      ) : null}
      <PoMeter stages={order.stages} caption={order.lifecycle} />
    </Pressable>
  );
}

function Chips({ tabs, chosen, onPick, label }: { tabs: { key: string; label: string; count: number }[]; chosen: string | null; onPick: (key: string) => void; label: string }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityRole="tablist"
      accessibilityLabel={label}
      contentContainerClassName="gap-stack px-margin pt-item"
    >
      {tabs.map((tab) => {
        const selected = tab.key === chosen;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${tab.label}, ${tab.count}`}
            onPress={() => onPick(tab.key)}
            className={cn("min-h-[44px] min-w-[44px] flex-row items-center gap-inline rounded-full px-4", selected ? "bg-primary active:bg-primary/90" : "bg-card active:bg-secondary")}
          >
            <Text className={cn("font-body-semibold text-[15px] leading-[20px]", selected ? "text-primary-foreground" : "text-foreground")}>{tab.label}</Text>
            <Text className={cn("font-mono text-[13px] leading-[18px]", selected ? "text-primary-foreground" : "text-muted-foreground")} style={mono}>
              {tab.count}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A project's purchase orders as on the website: delivery summary, mine and received, status filters, and each order with its stage. */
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

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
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
      <FlatList
        className="flex-1 bg-background"
        data={shown}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (data?.create ? 0 : insets.bottom) + space.group }]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        ListHeaderComponent={
          <View className="pb-item">
            <View className="px-margin">
              <ScreenTitle {...(data ? { eyebrow: data.project.name } : {})}>Purchase Orders</ScreenTitle>
              {data?.note ? <Text variant="caption">{data.note}</Text> : null}
              {load.state === "loading" ? <ListSkeleton label="Loading the purchase orders" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
              {data && orders.length === 0 ? (
                <View className="mt-group gap-item">
                  <Text className="text-muted-foreground">{data.create ? "No purchase orders on this project yet. Create the first one below." : "No purchase orders on this project yet. They show up here as soon as one is created."}</Text>
                  <Button variant="tinted" onPress={() => void WebBrowser.openBrowserAsync(data.url)}>
                    Open on the website
                  </Button>
                </View>
              ) : null}
            </View>
            {data ? <MoneySummary data={data} /> : null}
            {data && orders.length > 0 ? (
              <View className="px-margin pt-item">
                <Input
                  className="bg-card"
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search by number or supplier"
                  accessibilityLabel="Search purchase orders"
                  autoCorrect={false}
                  autoCapitalize="none"
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                />
              </View>
            ) : null}
            {data && orders.length > 0 && data.groups.length > 0 ? <Chips label="Whose purchase orders" tabs={data.groups} chosen={group} onPick={setPickedGroup} /> : null}
            {data && orders.length > 0 ? <Chips label="Status" tabs={data.filters} chosen={filter} onPick={setFilter} /> : null}
          </View>
        }
        ListEmptyComponent={
          orders.length > 0 ? (
            <View className="gap-item px-margin pt-item">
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
          ) : undefined
        }
        renderItem={({ item }) => <PurchaseOrderCard order={item} onPress={() => router.push({ pathname: "/purchase-order/[id]", params: { id: item.id } })} />}
      />
      {data?.create ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="px-margin pt-item">
            <Button variant="accent" onPress={() => router.push({ pathname: "/purchase-order-new/[projectId]", params: { projectId } })}>
              {data.create}
            </Button>
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
