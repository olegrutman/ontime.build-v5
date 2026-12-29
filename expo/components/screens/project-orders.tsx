import { Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { OrderTrail } from "@/components/order-trail";
import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { listProjectOrders, type ListProjectOrdersOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { formatMoney } from "@/lib/order-review";
import { filterOrders, type OrderRow, startingOrderFilter } from "@/lib/orders-view";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };
const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** The website's money summary: approved against requested, then its four tiles. */
function MoneySummary({ data }: { data: ListProjectOrdersOutput }) {
  const hero = data.hero;
  if (!hero) return null;
  return (
    <View className="gap-item pt-item">
      <View className="mx-margin rounded-card bg-brand p-inset">
        <Text className="font-body-semibold text-[13px] uppercase leading-[18px] tracking-wide text-accent">{hero.label}</Text>
        <Text className="mt-inline font-mono text-[34px] leading-[42px] text-brand-foreground" style={mono} numberOfLines={1} adjustsFontSizeToFit>
          {whole.format(hero.approved)}
        </Text>
        <Text className="text-[15px] leading-[20px] text-brand-foreground/60">of {whole.format(hero.requested)} requested</Text>
        <View className="mt-item h-[8px] overflow-hidden rounded-full bg-brand-foreground/15">
          <View className="h-[8px] rounded-full bg-emerald-500" style={{ width: `${Math.max(0, Math.min(100, hero.approvedPercent))}%` }} />
        </View>
        <Text className="mt-stack text-[13px] uppercase leading-[18px] text-brand-foreground/60">{hero.caption}</Text>
        {hero.open > 0 ? <Text className="mt-inline text-[13px] leading-[18px] text-brand-foreground/60">Open orders are {hero.averageAge} old on average</Text> : null}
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
                tile.tone === "approved" ? "text-emerald-700 dark:text-emerald-300" : tile.tone === "alert" ? "text-amber-800 dark:text-amber-300" : "text-foreground",
              )}
              style={mono}
            >
              {whole.format(tile.value)}
            </Text>
            <Text variant="caption" numberOfLines={2}>
              {tile.sub}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** One order as the website's row: number and marks, title, scope, the approval trail, then its amount and age. */
function OrderCard({ order, onPress }: { order: OrderRow; onPress: () => void }) {
  const amount = formatMoney(order.amount);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[order.number, order.title, order.trail.label, amount, order.yourMove ? "Your move" : null].filter(Boolean).join(", ")}
      accessibilityHint="Opens the order"
      onPress={onPress}
      className={cn("mx-margin gap-stack rounded-card bg-card p-inset active:bg-secondary", order.closed && "opacity-60")}
    >
      <View className="flex-row flex-wrap items-center gap-inline">
        {order.number ? (
          <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
            {order.number}
          </Text>
        ) : null}
        {order.pricing ? <Pill>{order.pricing}</Pill> : null}
        {order.yourMove ? <Pill tone="amber">Your move</Pill> : null}
        {order.correction ? <Pill tone="amber">{order.correction}</Pill> : null}
      </View>
      <Text className="font-body-semibold" numberOfLines={2} style={order.closed ? { textDecorationLine: "line-through" } : undefined}>
        {order.title}
      </Text>
      {order.scope ? (
        <Text variant="caption" numberOfLines={2}>
          {order.scope}
        </Text>
      ) : null}
      <OrderTrail trail={order.trail} />
      <View className="flex-row items-end gap-item">
        <View className="flex-1">
          <Text className="font-mono text-[17px] leading-[22px]" style={mono}>
            {amount}
          </Text>
          {order.cost != null ? (
            <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
              Your cost {formatMoney(order.cost)}
            </Text>
          ) : null}
        </View>
        <View className="items-end gap-inline">
          {order.billing ? <Pill tone={order.billing.startsWith("Paid") ? "green" : "neutral"}>{order.billing}</Pill> : null}
          <Text className={cn("font-mono text-[13px] leading-[18px]", order.stale ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground")} style={mono}>
            {order.age}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

/** A project's change orders or work orders as on the website: money summary, filters, and each order with its trail. */
export function ProjectOrdersScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listProjectOrders({ id: projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the orders. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const orders = data?.orders ?? [];
  const filter = chosen ?? startingOrderFilter(data?.filters ?? []);
  const shown = filterOrders(orders, filter, query);
  const plural = (data?.title ?? "Orders").toLowerCase();
  const create = data?.create;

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
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (create ? 0 : insets.bottom) + space.group }]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        ListHeaderComponent={
          <View className="pb-item">
            <View className="px-margin">
              <ScreenTitle {...(data ? { eyebrow: data.project.name } : {})}>{data?.title ?? "Orders"}</ScreenTitle>
              {load.state === "loading" ? <ListSkeleton label="Loading the orders" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
              {data && orders.length === 0 ? (
                <View className="mt-group gap-item">
                  <Text className="text-muted-foreground">
                    No {plural} yet. {data.create ? "Start the first one below." : "They show up here as soon as one is created for this project."}
                  </Text>
                  {data.create ? undefined : (
                    <Button variant="tinted" onPress={() => void WebBrowser.openBrowserAsync(data.url)}>
                      Open on the website
                    </Button>
                  )}
                </View>
              ) : null}
            </View>
            {data ? <MoneySummary data={data} /> : null}
            {data?.quotes ? (
              <View className="px-margin pt-item">
                <Button
                  variant="tinted"
                  accessibilityLabel={`${data.quotes.label}, ${data.quotes.count} saved`}
                  onPress={() => router.push({ pathname: "/proposals/[projectId]", params: { projectId } })}
                >
                  {data.quotes.count > 0 ? `${data.quotes.label} (${data.quotes.count})` : data.quotes.label}
                </Button>
              </View>
            ) : null}
            {data && orders.length > 0 ? (
              <View className="px-margin pt-item">
                <Input
                  className="bg-card"
                  value={query}
                  onChangeText={setQuery}
                  placeholder={`Search ${plural}`}
                  accessibilityLabel={`Search ${plural}`}
                  autoCorrect={false}
                  autoCapitalize="none"
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                />
              </View>
            ) : null}
            {data && orders.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                accessibilityRole="tablist"
                contentContainerClassName="gap-stack px-margin pt-item"
              >
                {data.filters.map((tab) => {
                  const selected = tab.key === filter;
                  return (
                    <Pressable
                      key={tab.key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${tab.label}, ${tab.count}`}
                      onPress={() => setChosen(tab.key)}
                      className={cn(
                        "min-h-[44px] min-w-[44px] flex-row items-center gap-inline rounded-full px-4",
                        selected ? "bg-primary active:bg-primary/90" : "bg-card active:bg-secondary",
                      )}
                    >
                      <Text className={cn("font-body-semibold text-[15px] leading-[20px]", selected ? "text-primary-foreground" : "text-foreground")}>{tab.label}</Text>
                      <Text className={cn("font-mono text-[13px] leading-[18px]", selected ? "text-primary-foreground" : "text-muted-foreground")} style={mono}>
                        {tab.count}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          orders.length > 0 ? (
            <View className="gap-item px-margin pt-item">
              <Text className="text-muted-foreground">{query.trim() ? `Nothing here matches "${query.trim()}".` : "Nothing in this view."}</Text>
              <Button
                variant="tinted"
                onPress={() => {
                  setQuery("");
                  setChosen("all");
                }}
              >
                {`Show all ${plural}`}
              </Button>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => <OrderCard order={item} onPress={() => router.push({ pathname: "/order/[id]", params: { id: item.id } })} />}
      />
      {create ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="px-margin pt-item">
            <Button variant="accent" onPress={() => router.push({ pathname: "/order-new/[projectId]", params: { projectId } })}>
              {create}
            </Button>
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
