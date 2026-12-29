import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { listProjectRfis } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { filterRfis, rfiLine, type RfiRow, rfiTone } from "@/lib/rfis";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

/** One RFI as the website's card: number, status, urgency, the title, the start of the question and who asked whom. */
function RfiCard({ rfi, onPress }: { rfi: RfiRow; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[rfi.number, rfi.statusLabel, rfi.urgencyLabel, rfi.yourMove ? "Your move" : null, rfi.title, rfiLine(rfi)].filter(Boolean).join(", ")}
      onPress={onPress}
      className="mx-margin gap-stack rounded-card bg-card p-inset active:bg-secondary"
    >
      <View className="flex-row flex-wrap items-center gap-inline">
        <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
          {rfi.number}
        </Text>
        <Pill tone={rfiTone(rfi.tone)}>{rfi.statusLabel}</Pill>
        {rfi.urgencyLabel ? <Pill>{rfi.urgencyLabel}</Pill> : null}
        {rfi.yourMove ? <Pill tone="amber">Your move</Pill> : null}
      </View>
      <Text className="font-heading text-[22px] leading-[28px]" numberOfLines={2}>
        {rfi.title}
      </Text>
      <Text className="text-[15px] leading-[20px] text-muted-foreground" numberOfLines={2}>
        {rfi.question}
      </Text>
      <Text variant="caption">{rfiLine(rfi)}</Text>
    </Pressable>
  );
}

/** A project's RFIs as on the website: status tabs with counts, search, each question as a card, and New RFI. */
export function ProjectRfisScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listProjectRfis({ id: projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the RFIs. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const rfis = data?.rfis ?? [];
  const shown = filterRfis(rfis, filter, query);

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
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (data?.canCreate ? 0 : insets.bottom) + space.group }]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        ListHeaderComponent={
          <View className="pb-item">
            <View className="px-margin">
              <ScreenTitle {...(data ? { eyebrow: data.project.name } : {})}>RFIs</ScreenTitle>
              <Text variant="caption">Questions between the companies on this project, and their answers.</Text>
              {load.state === "loading" ? <ListSkeleton label="Loading the RFIs" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            </View>
            {data && rfis.length === 0 ? (
              <View className="gap-inline px-margin pt-group">
                <Text className="font-body-semibold">No RFIs yet</Text>
                <Text className="text-muted-foreground">Submit an RFI to get answers from your project team.</Text>
              </View>
            ) : null}
            {data && rfis.length > 0 ? (
              <>
                <View className="px-margin pt-item">
                  <Input
                    className="bg-card"
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search RFIs…"
                    accessibilityLabel="Search RFIs"
                    autoCorrect={false}
                    autoCapitalize="none"
                    returnKeyType="search"
                    clearButtonMode="while-editing"
                  />
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  accessibilityRole="tablist"
                  accessibilityLabel="RFI status"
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
              </>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          rfis.length > 0 ? (
            <View className="gap-item px-margin pt-item">
              <Text className="font-body-semibold">No RFIs match the filter</Text>
              <Text className="text-muted-foreground">Try changing the filter or search term.</Text>
              <Button
                variant="tinted"
                onPress={() => {
                  setQuery("");
                  setFilter("ALL");
                }}
              >
                Show all RFIs
              </Button>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => <RfiCard rfi={item} onPress={() => router.push({ pathname: "/rfi/[id]", params: { id: item.id } })} />}
      />
      {data?.canCreate ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="px-margin pt-item">
            <Button variant="accent" onPress={() => router.push({ pathname: "/rfi-new/[projectId]", params: { projectId } })}>
              New RFI
            </Button>
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
