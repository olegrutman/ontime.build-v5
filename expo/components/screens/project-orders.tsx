import { Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { SymbolView } from "expo-symbols";
import { KeyboardAvoidingView, Platform, FlatList, Pressable, RefreshControl, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppTabBar } from "@/components/app-tab-bar";
import { Pill } from "@/components/pill";
import { StageStrip, StepBars } from "@/components/stage-strip";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listProjectOrders, type ListProjectOrdersOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { formatMoney } from "@/lib/order-review";
import { filterOrders, type OrderRow, trailSteps } from "@/lib/orders-view";
import { orderStages, startingStage } from "@/lib/pipeline";
import { symbolProps } from "@/lib/symbols";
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

/** One order as a pipeline card: number and pricing, title, where it stands with its four bars, the amount and, when it waits on the company, the button. */
function OrderCard({ order, onPress }: { order: OrderRow; onPress: () => void }) {
  const amount = formatMoney(order.amount);
  const standing = [order.correction ?? order.trail.label, order.age].filter(Boolean).join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[order.title, order.number, standing, amount, order.yourMove ? "Waiting on you" : null].filter(Boolean).join(", ")}
      accessibilityHint="Opens the order"
      onPress={onPress}
      className={cn("mx-margin mt-stack rounded-card border border-border bg-card p-inset active:bg-secondary", order.closed && "opacity-60")}
    >
      <View className="flex-row items-center justify-between gap-stack">
        <View className="rounded-[6px] bg-secondary px-[7px] py-[2px]">
          <Text className="font-mono text-[12px] leading-[16px] text-muted-foreground" style={mono}>
            {order.number ?? "No number"}
          </Text>
        </View>
        {order.pricing ? <Pill>{order.pricing}</Pill> : null}
      </View>
      <Text className="mt-stack font-body-semibold text-[16px] leading-[21px]" numberOfLines={2} style={order.closed ? { textDecorationLine: "line-through" } : undefined}>
        {order.title}
      </Text>
      <Text className={cn("mt-[2px] text-[13px] leading-[18px]", order.stale ? "text-amber-800 dark:text-amber-300" : "text-muted-foreground")} numberOfLines={2}>
        {standing}
      </Text>
      <View className="mt-item">
        <StepBars steps={trailSteps(order.trail)} label={order.trail.label} />
      </View>
      <View className="mt-item min-h-[44px] flex-row items-center justify-between gap-item">
        <Text className="flex-1 font-mono text-[18px] leading-[24px]" style={mono} numberOfLines={1} adjustsFontSizeToFit>
          {amount}
        </Text>
        {order.yourMove && !order.closed ? (
          <View className="min-h-[44px] min-w-[96px] items-center justify-center rounded-control bg-brand px-inset dark:bg-accent">
            <Text className="font-body-semibold text-[15px] leading-[20px] text-brand-foreground dark:text-accent-foreground">Review</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** A project's change orders or work orders as a pipeline: stages across the top with their totals, the chosen stage's cards below, the bottom bar beneath. */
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
              <Text accessibilityRole="header" className="mt-inline font-heading text-[32px] uppercase leading-[34px]">
                {data?.title ?? "Orders"}
              </Text>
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
            {data && orders.length > 0 ? (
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
                  className="min-h-[44px] flex-1 font-body text-[15.5px] text-foreground"
                />
              </View>
            ) : null}
            {data && orders.length > 0 ? <StageStrip stages={stages} chosen={stageKey} onChoose={setChosen} noun="order" /> : null}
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
