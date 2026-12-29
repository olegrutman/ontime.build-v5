import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listProjectReturns } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { filterReturns, returnCardLine, type ReturnRow, returnTone } from "@/lib/returns";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

/** One return as the website's card: number, status, the reason, how many items, the pickup day, urgency and the credit. */
function ReturnCard({ ret, onPress }: { ret: ReturnRow; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[ret.number, ret.statusLabel, ret.reasonLine, returnCardLine(ret), ret.urgency, ret.credit].filter(Boolean).join(", ")}
      onPress={onPress}
      className="mx-margin gap-stack rounded-card bg-card p-inset active:bg-secondary"
    >
      <View className="flex-row flex-wrap items-center gap-inline">
        <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
          {ret.number}
        </Text>
        <Pill tone={returnTone(ret.tone)}>{ret.statusLabel}</Pill>
        {ret.urgency ? <Pill tone={ret.urgency === "Emergency" ? "red" : ret.urgency === "Urgent" ? "amber" : "neutral"}>{ret.urgency}</Pill> : null}
      </View>
      <Text className="font-heading text-[22px] leading-[28px]" numberOfLines={2}>
        {ret.reasonLine}
      </Text>
      <Text variant="caption">{returnCardLine(ret)}</Text>
      {ret.credit ? (
        <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
          {ret.credit}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** A project's material returns as on the website: the status filter, each return as a card, and Create Return. */
export function ProjectReturnsScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listProjectReturns({ id: projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the returns. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [filter, setFilter] = useState("all");
  const returns = data?.returns ?? [];
  const shown = filterReturns(returns, filter);

  return (
    <View className="flex-1 bg-background">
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
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (data?.canCreate ? 0 : insets.bottom) + space.group }]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        ListHeaderComponent={
          <View className="pb-item">
            <View className="px-margin">
              <ScreenTitle {...(data ? { eyebrow: data.project.name } : {})}>Returns</ScreenTitle>
              <Text variant="caption">Delivered material going back to a supplier, and the credit for it.</Text>
              {load.state === "loading" ? <ListSkeleton label="Loading the returns" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            </View>
            {data && returns.length === 0 ? (
              <View className="gap-inline px-margin pt-group">
                <Text className="font-body-semibold">No returns yet</Text>
                <Text className="text-muted-foreground">
                  {data.canCreate ? "Create a return to send delivered material back to a supplier." : "Returns for this project will appear here once one is sent to your company."}
                </Text>
              </View>
            ) : null}
            {data && returns.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel="Return status" contentContainerClassName="gap-stack px-margin pt-item">
                {data.filters.map((tab) => {
                  const selected = tab.key === filter;
                  return (
                    <Pressable
                      key={tab.key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${tab.label}, ${tab.count}`}
                      onPress={() => setFilter(tab.key)}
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
            ) : null}
          </View>
        }
        ListEmptyComponent={
          returns.length > 0 ? (
            <View className="gap-item px-margin pt-item">
              <Text className="font-body-semibold">No returns found.</Text>
              <Button variant="tinted" onPress={() => setFilter("all")}>
                Show all returns
              </Button>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => <ReturnCard ret={item} onPress={() => router.push({ pathname: "/return/[id]", params: { id: item.id } })} />}
      />
      {data?.canCreate ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="px-margin pt-item">
            <Button variant="accent" onPress={() => router.push({ pathname: "/return-new/[projectId]", params: { projectId } })}>
              Create Return
            </Button>
          </View>
        </View>
      ) : null}
    </View>
  );
}
