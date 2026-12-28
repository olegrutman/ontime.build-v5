import * as WebBrowser from "expo-web-browser";
import { FlatList, RefreshControl, View } from "react-native";

import { ListRow, ListSkeleton, LoadFailed, RowSeparator, ScreenTitle } from "@/components/screen-parts";
import { Text } from "@/components/ui/Text";
import { listAlerts, markAlertRead, type ListAlertsOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { timeAgo } from "@/lib/waiting";

type Alert = ListAlertsOutput["alerts"][number];

export function alertsHeadline(count: number): string {
  if (count === 0) return "No new alerts";
  return count === 1 ? "1 new alert" : `${count} new alerts`;
}

/** The website's bell: unread alerts, newest first. Opening one marks it read and shows the page it is about. */
export function AlertsScreen() {
  const padding = useTabScreenPadding();
  const colors = useThemeColors();
  const { load, refreshing, refresh, setData } = useLoad(listAlerts, "Couldn't load your alerts. Check your connection.");
  const alerts = load.state === "ready" ? load.data.alerts : [];

  const open = (alert: Alert) => {
    // Gone from the list at once; if the save fails the next refresh brings it back.
    setData((data) => ({ alerts: data.alerts.filter((entry) => entry.id !== alert.id) }));
    markAlertRead({ id: alert.id }).catch(() => void refresh("quiet"));
    void WebBrowser.openBrowserAsync(alert.url);
  };

  return (
    <FlatList
      className="flex-1 bg-background"
      data={alerts}
      keyExtractor={(item) => item.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
      contentContainerStyle={[readable, padding]}
      ListHeaderComponent={
        <View className="px-margin pb-inset">
          <ScreenTitle>{load.state === "ready" ? alertsHeadline(alerts.length) : "Alerts"}</ScreenTitle>
          {load.state === "loading" ? <ListSkeleton label="Loading your alerts" /> : null}
          {load.state === "failed" ? (
            <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
          ) : null}
          {load.state === "ready" && alerts.length === 0 ? (
            <Text className="mt-stack text-muted-foreground">
              Approvals, submissions and reminders from your projects show up here as they happen.
            </Text>
          ) : null}
        </View>
      }
      ItemSeparatorComponent={RowSeparator}
      renderItem={({ item }) => {
        const when = timeAgo(item.createdAt);
        return (
          <ListRow
            title={item.title}
            detail={item.body ?? when}
            opens="website"
            label={[item.title, item.body, when].filter(Boolean).join(", ")}
            hint="Marks it read and opens it on the Ontime website"
            onPress={() => open(item)}
            trailing={item.body && when ? <Text variant="caption">{when}</Text> : undefined}
          />
        );
      }}
    />
  );
}
