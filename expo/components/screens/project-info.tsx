import { Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getProjectInfo, type GetProjectInfoOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

type Card = GetProjectInfoOutput["cards"][number];
const mono = { fontVariant: ["tabular-nums" as const] };

/** One card of the page: its title and count, the filled rows, the missing ones on request, feature marks and a note. */
function InfoCard({ card }: { card: Card }) {
  const [showMissing, setShowMissing] = useState(false);
  return (
    <View className="mx-margin rounded-card bg-card">
      <View className="flex-row flex-wrap items-center gap-stack px-inset pt-inset">
        <Text accessibilityRole="header" className="flex-1 font-heading text-[20px] uppercase leading-[26px]">
          {card.title}
        </Text>
        <Text variant="caption" className="font-body-semibold">
          {card.count}
        </Text>
      </View>
      {card.chips.length > 0 ? (
        <View className="flex-row flex-wrap gap-stack px-inset pt-item">
          {card.chips.map((chip) => (
            <View key={chip.label} accessible accessibilityLabel={`${chip.label}, ${chip.on ? "included" : "not included"}`}>
              <Pill tone={chip.on ? "green" : "neutral"}>{chip.label}</Pill>
            </View>
          ))}
        </View>
      ) : null}
      <View className="px-inset pb-stack pt-stack">
        {card.empty ? <Text className="py-item text-muted-foreground">{card.empty}</Text> : null}
        {card.rows.map((row, index) => (
          <View key={`${row.label}-${index}`}>
            {index > 0 ? <View className="h-hairline bg-border" /> : null}
            <View accessible accessibilityLabel={`${row.label}, ${row.value}`} className="min-h-[44px] flex-row items-start gap-item py-item">
              <Text className="flex-1 text-muted-foreground">{row.label}</Text>
              <Text className="flex-1 text-right font-body-semibold">{row.value}</Text>
            </View>
          </View>
        ))}
        {showMissing
          ? card.missing.map((label) => (
              <View key={label}>
                <View className="h-hairline bg-border" />
                <View accessible accessibilityLabel={`${label}, not entered`} className="min-h-[44px] flex-row items-start gap-item py-item">
                  <Text className="flex-1 text-muted-foreground">{label}</Text>
                  <Text className="text-right text-muted-foreground">—</Text>
                </View>
              </View>
            ))
          : null}
        {card.note ? (
          <Text variant="caption" className="pt-stack">
            {card.note}
          </Text>
        ) : null}
      </View>
      {card.missing.length > 0 ? (
        <View className="px-stack pb-stack">
          <Button variant="ghost" onPress={() => setShowMissing((shown) => !shown)}>
            {showMissing ? "Hide empty fields" : `Show missing info (${card.missing.length})`}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

/** The website's Project Information page, read-only: the navy header with its six figures, then each card in the same order. */
export function ProjectInfoScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const fetcher = useCallback(() => getProjectInfo({ id: projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the project information. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;

  return (
    <>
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
      <ScrollView
        className="flex-1 bg-background"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group, gap: space.item }]}
      >
        {!data ? (
          <View className="px-margin">
            {load.state === "loading" ? <ListSkeleton label="Loading the project information" /> : null}
            {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          </View>
        ) : null}
        {data ? (
          <>
            {/* The website's navy header: always navy, in light and dark. */}
            <View className="mx-margin gap-item rounded-card bg-brand p-inset">
              <Text className="font-body-semibold text-[12px] uppercase leading-[16px] text-brand-foreground/60">Project Information</Text>
              <Text accessibilityRole="header" className="font-heading-heavy text-[34px] leading-[40px] text-brand-foreground">
                {data.project.name}
              </Text>
              <Text className="text-[15px] leading-[20px] text-brand-foreground/60">{data.location}</Text>
              <View className="flex-row flex-wrap gap-inline">
                {data.tags.map((tag) => (
                  <View key={tag.label} className={cn("rounded-full px-2 py-[3px]", tag.isStatus ? "bg-emerald-400/20" : "bg-brand-foreground/10")}>
                    <Text className={cn("font-body-semibold text-[11px] uppercase leading-[14px] tracking-wide", tag.isStatus ? "text-emerald-300" : "text-brand-foreground")}>{tag.label}</Text>
                  </View>
                ))}
              </View>
              <View className="flex-row flex-wrap">
                {data.stats.map((stat) => (
                  <View key={stat.label} accessible accessibilityLabel={`${stat.label}, ${stat.value}`} className="w-1/2 border-t border-brand-foreground/15 py-stack pr-stack">
                    <Text className="font-body-semibold text-[11px] uppercase leading-[14px] text-brand-foreground/60">{stat.label}</Text>
                    <Text className={cn("text-[15px] leading-[20px] text-brand-foreground", stat.mono ? "font-mono" : "font-body-semibold")} style={stat.mono ? mono : undefined}>
                      {stat.value}
                    </Text>
                  </View>
                ))}
              </View>
              <Text className="text-[12px] leading-[16px] text-brand-foreground/60">{data.subtitle}</Text>
            </View>
            {data.cards.map((card) => (
              <InfoCard key={card.title} card={card} />
            ))}
            <View className="px-margin pt-item">
              <Text variant="caption">Changing project information is on the website, for the project's creator.</Text>
              <Button variant="ghost" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(data.url)}>
                Open on the website
              </Button>
            </View>
          </>
        ) : null}
      </ScrollView>
    </>
  );
}
