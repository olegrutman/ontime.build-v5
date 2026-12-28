import { RefreshControl, SectionList, View } from "react-native";

import { ListSkeleton, LoadFailed, RowSeparator, ScreenTitle, SectionTitle, WaitingRow } from "@/components/screen-parts";
import { Text } from "@/components/ui/Text";
import { getToday } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { waitingHeadline, waitingSections } from "@/lib/waiting";

const dayName = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });

/** What is waiting on the person's company across their projects; an order opens in the app, the rest on the website. */
export function TodayScreen() {
  const padding = useTabScreenPadding();
  const colors = useThemeColors();
  const { load, refreshing, refresh } = useLoad(getToday, "Couldn't load what's waiting on you. Check your connection.");
  const items = load.state === "ready" ? load.data.items : [];

  return (
    <SectionList
      className="flex-1 bg-background"
      sections={waitingSections(items)}
      keyExtractor={(item) => `${item.kind}:${item.id}`}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
      contentContainerStyle={[readable, padding]}
      ListHeaderComponent={
        <View className="px-margin">
          <ScreenTitle eyebrow={dayName.format(new Date())}>
            {load.state === "ready" ? waitingHeadline(items.length) : "Today"}
          </ScreenTitle>
          {load.state === "loading" ? <ListSkeleton label="Loading what's waiting on you" /> : null}
          {load.state === "failed" ? (
            <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
          ) : null}
          {load.state === "ready" && items.length === 0 ? (
            <Text className="mt-stack text-muted-foreground">
              Invoices, orders, Field Reports and project invitations show up here when they need your company.
            </Text>
          ) : null}
        </View>
      }
      renderSectionHeader={({ section }) => <SectionTitle>{section.title}</SectionTitle>}
      ItemSeparatorComponent={RowSeparator}
      renderItem={({ item }) => <WaitingRow item={item} />}
    />
  );
}
