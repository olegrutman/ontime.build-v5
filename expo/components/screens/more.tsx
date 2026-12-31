import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { RefreshControl, ScrollView, View } from "react-native";

import { ListRow, ListSkeleton, LoadFailed, RowSeparator, ScreenTitle } from "@/components/screen-parts";
import { Text } from "@/components/ui/Text";
import { getMe } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const PAGES = [
  { key: "reports", title: "Reports", detail: "Yearly and project reports, billed or cash" },
  { key: "requests", title: "Field Report requests", detail: "What you ask the companies you hired, and when" },
  { key: "reminders", title: "Reminders", detail: "Your own follow-ups and due dates" },
  { key: "team", title: "My Team", detail: "People in your company and what they can see" },
  { key: "partners", title: "Partners", detail: "Companies you work with" },
] as const;

/** The website's side menu beyond projects: Reports opens in the app; the other pages open on the website until the app has its own screens for them. */
export function MoreScreen() {
  const padding = useTabScreenPadding();
  const colors = useThemeColors();
  const router = useRouter();
  const { load, refreshing, refresh } = useLoad(getMe, "Couldn't load this menu. Check your connection.");
  const links = load.state === "ready" ? load.data.links : undefined;

  return (
    <ScrollView
      className="flex-1 bg-background"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
      contentContainerStyle={[readable, padding]}
    >
      <View className="px-margin pb-item">
        <ScreenTitle>More</ScreenTitle>
        {load.state === "loading" ? <ListSkeleton label="Loading the menu" /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        {load.state === "ready" && !links ? <Text className="mt-stack text-muted-foreground">These pages are on the Ontime website.</Text> : null}
      </View>
      {links
        ? PAGES.map((page, index) => (
            <View key={page.key}>
              {index > 0 ? <RowSeparator /> : null}
              <ListRow
                title={page.title}
                detail={page.detail}
                opens={page.key === "reminders" ? "website" : "screen"}
                label={page.title}
                onPress={() =>
                  page.key === "reports"
                    ? router.push("/reports")
                    : page.key === "requests"
                      ? router.push("/field-report-requests")
                      : page.key === "team"
                        ? router.push("/company-team")
                        : page.key === "partners"
                          ? router.push("/partners")
                          : void WebBrowser.openBrowserAsync(links[page.key])
                }
              />
            </View>
          ))
        : null}
    </ScrollView>
  );
}
