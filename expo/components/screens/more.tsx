import { useRouter } from "expo-router";
import { RefreshControl, ScrollView, View } from "react-native";

import { ListRow, ListSkeleton, LoadFailed, RowSeparator, ScreenTitle } from "@/components/screen-parts";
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
  { key: "account", title: "Profile and settings", detail: "Your details, company, notifications and password" },
] as const;

/** The website's side menu beyond projects; every page opens in the app. */
export function MoreScreen() {
  const padding = useTabScreenPadding();
  const colors = useThemeColors();
  const router = useRouter();
  const { load, refreshing, refresh } = useLoad(getMe, "Couldn't load this menu. Check your connection.");
  const ready = load.state === "ready";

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
      </View>
      {ready
        ? PAGES.map((page, index) => (
            <View key={page.key}>
              {index > 0 ? <RowSeparator /> : null}
              <ListRow
                title={page.title}
                detail={page.detail}
                opens="screen"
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
                          : page.key === "account"
                            ? router.navigate("/account")
                            : router.push("/reminders")
                }
              />
            </View>
          ))
        : null}
    </ScrollView>
  );
}
