import { Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { SymbolView } from "expo-symbols";
import { KeyboardAvoidingView, Platform, FlatList, Pressable, RefreshControl, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppTabBar } from "@/components/app-tab-bar";
import { StageChips, TrackRow } from "@/components/tracks";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listProjectOrders, type ListProjectOrdersOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { formatMoney } from "@/lib/order-review";
import { filterOrders, type OrderRow } from "@/lib/orders-view";
import { orderStages, startingStage } from "@/lib/pipeline";
import { symbolProps } from "@/lib/symbols";
import { priceMarks, shortPricing, workBars, workStep, workText } from "@/lib/two-tracks";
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

/** One order as two tracks: number and pricing, title and amount, then where the work stands and where the price stands, each on its own line. */
function OrderCard({ order, onPress }: { order: OrderRow; onPress: () => void }) {
  const amount = formatMoney(order.amount);
  const yours = order.yourMove && !order.closed;
  const priceText = order.correction ?? order.trail.label;
  const work = order.work;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[order.title, order.number, amount, work ? `Work: ${workText(work)}` : null, `Price: ${priceText}`, yours ? "Waiting on you" : null].filter(Boolean).join(", ")}
      accessibilityHint="Opens the order"
      onPress={onPress}
      className={cn("mx-margin mt-stack rounded-card border bg-card p-inset active:bg-secondary", yours ? "border-accent" : "border-border", order.closed && "opacity-60")}
    >
      <View className="flex-row items-start justify-between gap-item">
        <View className="flex-1">
          <Text className="font-mono text-[11.5px] uppercase leading-[16px] text-muted-foreground" style={mono} numberOfLines={1}>
            {[order.number ?? "No number", shortPricing(order.pricing)].filter(Boolean).join(" · ")}
          </Text>
          <Text className="mt-[1px] font-body-semibold text-[16px] leading-[21px]" numberOfLines={2} style={order.closed ? { textDecorationLine: "line-through" } : undefined}>
            {order.title}
          </Text>
        </View>
        <Text className="font-mono text-[16.5px] leading-[22px]" style={mono}>
          {amount}
        </Text>
      </View>
      {work ? <TrackRow name="Work" marks={workBars(work)} text={workText(work)} tone={workStep(work) === 2 ? "settled" : "plain"} /> : null}
      <TrackRow name="Price" marks={priceMarks(order.trail, yours)} text={priceText} tone={yours ? "yours" : order.trail.tone === "approved" && !order.closed ? "settled" : "plain"} />
      {order.age && order.age !== "Closed" && !order.closed && order.trail.tone !== "approved" ? (
        <Text className={cn("mt-[8px] text-[12px] leading-[16px]", order.stale ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground")} numberOfLines={1}>
          {order.age}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** A project's change orders or work orders as two tracks: stages across the top as chips, the chosen stage's cards below with a Work line and a Price line each, the bottom bar beneath. */
export function ProjectOrdersScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listProjectOrders({ id: projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the orders. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [query, setQuery] = useState("");
  // The search field stays folded behind its button until it is asked for, as drawn.
  const [searching, setSearching] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const orders = data?.orders ?? [];
  const plural = (data?.title ?? "Orders").toLowerCase();
  // Searching looks through every order; the stages then show where the matches stand.
  const stages = orderStages(filterOrders(orders, "all", query));
  const stageKey = stages.some((stage) => stage.key === chosen) ? (chosen as string) : startingStage(stages);
  const shown = stages.find((stage) => stage.key === stageKey)?.data ?? [];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: false }} />
      <FlatList
        className="flex-1 bg-background"
        data={shown}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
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
                  {data?.project.name ?? "Back"}
                </Text>
              </Pressable>
              <View className="mt-inline flex-row items-center gap-item">
                <Text accessibilityRole="header" className="flex-1 font-heading text-[32px] uppercase leading-[34px]">
                  {data?.title ?? "Orders"}
                </Text>
                {data && orders.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={searching ? "Close the search" : `Search ${plural}`}
                    accessibilityState={{ expanded: searching }}
                    onPress={() => {
                      if (searching) setQuery("");
                      setSearching(!searching);
                    }}
                    className={cn("h-[44px] w-[44px] items-center justify-center rounded-[14px] border active:bg-secondary", searching ? "border-brand bg-secondary dark:border-foreground" : "border-border bg-card")}
                  >
                    <SymbolView {...symbolProps(searching ? "xmark" : "magnifyingglass")} size={19} tintColor={colors.foreground} style={{ width: 19, height: 19 }} />
                  </Pressable>
                ) : null}
              </View>
              {load.state === "loading" ? <ListSkeleton label="Loading the orders" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
              {data && orders.length === 0 ? (
                <View className="mt-group gap-item">
                  <Text className="text-muted-foreground">
                    No {plural} yet. {data.create ? "Start the first one with the amber + button below." : "They show up here as soon as one is created for this project."}
                  </Text>
                  {data.create ? undefined : (
                    <Button variant="tinted" onPress={() => void WebBrowser.openBrowserAsync(data.url)}>
                      Open on the website
                    </Button>
                  )}
                </View>
              ) : null}
            </View>
            {data && orders.length > 0 && searching ? (
              <View className="mx-margin mt-item min-h-[46px] flex-row items-center gap-stack rounded-[14px] bg-secondary px-[14px]">
                <SymbolView {...symbolProps("magnifyingglass")} size={19} tintColor={colors.mutedForeground} style={{ width: 19, height: 19 }} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search by name, number or room"
                  placeholderTextColor={colors.mutedForeground}
                  accessibilityLabel={`Search ${plural}`}
                  autoCorrect={false}
                  autoCapitalize="none"
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                  autoFocus
                  className="min-h-[44px] flex-1 font-body text-[15.5px] text-foreground"
                />
              </View>
            ) : null}
            {data && orders.length > 0 ? <StageChips stages={stages} chosen={stageKey} onChoose={setChosen} noun="order" /> : null}
            {orders.length > 0 && shown.length === 0 ? (
              <View className="gap-item px-margin pt-margin">
                <Text className="text-muted-foreground">{query.trim() ? `Nothing in this stage matches "${query.trim()}".` : "Nothing in this stage right now."}</Text>
                {query.trim() ? (
                  <Button variant="tinted" onPress={() => setQuery("")}>
                    Clear the search
                  </Button>
                ) : undefined}
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => <OrderCard order={item} onPress={() => router.push({ pathname: "/order/[id]", params: { id: item.id } })} />}
        ListFooterComponent={
          data ? (
            <View className="pt-margin">
              {data.quotes ? (
                <View className="px-margin pb-item">
                  <Button
                    variant="tinted"
                    accessibilityLabel={`${data.quotes.label}, ${data.quotes.count} saved`}
                    onPress={() => router.push({ pathname: "/proposals/[projectId]", params: { projectId } })}
                  >
                    {data.quotes.count > 0 ? `${data.quotes.label} (${data.quotes.count})` : data.quotes.label}
                  </Button>
                </View>
              ) : null}
              <MoneySummary data={data} />
            </View>
          ) : undefined
        }
      />
      <AppTabBar active="projects" projectId={projectId} />
    </KeyboardAvoidingView>
  );
}
