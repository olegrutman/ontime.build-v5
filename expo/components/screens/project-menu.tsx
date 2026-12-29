import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListRow, ListSkeleton, LoadFailed, RowSeparator, SectionTitle } from "@/components/screen-parts";
import { Text } from "@/components/ui/Text";
import { getProjectOverview } from "@/lib/api.gen";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { recallMenu, rememberMenu } from "@/lib/project-overview";
import { space } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** Every section of one project, grouped as on the website and limited to what this company may use. */
export function ProjectMenuScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const fetcher = useCallback(async () => {
    // Opened from the Overview, the menu is already here; opened on its own, it is fetched.
    const known = recallMenu(id);
    if (known) return known;
    const overview = await getProjectOverview({ id, today: localDay() });
    rememberMenu(id, overview.project.name, overview.menu);
    return { name: overview.project.name, menu: overview.menu };
  }, [id]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load the project menu. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}
    >
      <View className="px-margin">
        {data ? <Text className="text-muted-foreground">{data.name}</Text> : null}
        {load.state === "loading" ? <ListSkeleton label="Loading the project menu" /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
      </View>
      {data?.menu.map((group, groupIndex) => (
        <View key={group.title ?? `group-${groupIndex}`}>
          {group.title ? <SectionTitle>{group.title}</SectionTitle> : <View className="h-[12px]" />}
          {group.items.map((item, index) => {
            const inApp = item.opens === "overview" || item.opens === "invoices" || item.screen === "orders" || item.screen === "purchase-orders" || item.screen === "field-reports" || item.screen === "reports" || item.screen === "rfis" || item.screen === "team" || item.screen === "project-info" || item.screen === "sov" || item.screen === "returns";
            return (
              <View key={item.key}>
                {index > 0 ? <RowSeparator /> : null}
                <ListRow
                  title={item.label}
                  opens={inApp ? "screen" : "website"}
                  label={item.badge > 0 ? `${item.label}, ${item.badge} waiting` : item.label}
                  onPress={() => {
                    if (item.opens === "overview") router.back();
                    else if (item.opens === "invoices") {
                      router.back();
                      router.push({ pathname: "/invoices/[projectId]", params: { projectId: id } });
                    } else if (item.screen === "orders") {
                      router.back();
                      router.push({ pathname: "/orders/[projectId]", params: { projectId: id } });
                    } else if (item.screen === "purchase-orders") {
                      router.back();
                      router.push({ pathname: "/purchase-orders/[projectId]", params: { projectId: id } });
                    } else if (item.screen === "field-reports") {
                      router.back();
                      router.push({ pathname: "/field-reports/[projectId]", params: { projectId: id } });
                    } else if (item.screen === "reports") {
                      router.back();
                      router.push({ pathname: "/reports/[projectId]", params: { projectId: id } });
                    } else if (item.screen === "rfis") {
                      router.back();
                      router.push({ pathname: "/rfis/[projectId]", params: { projectId: id } });
                    } else if (item.screen === "team") {
                      router.back();
                      router.push({ pathname: "/team/[projectId]", params: { projectId: id } });
                    } else if (item.screen === "project-info") {
                      router.back();
                      router.push({ pathname: "/project-info/[projectId]", params: { projectId: id } });
                    } else if (item.screen === "returns") {
                      router.back();
                      router.push({ pathname: "/returns/[projectId]", params: { projectId: id } });
                    } else if (item.screen === "sov") {
                      router.back();
                      router.push({ pathname: "/sov/[projectId]", params: { projectId: id } });
                    } else void WebBrowser.openBrowserAsync(item.url);
                  }}
                  trailing={
                    item.badge > 0 ? (
                      <View className="min-w-[24px] items-center rounded-full bg-accent px-2 py-[2px]">
                        <Text className="font-mono text-[13px] leading-[18px] text-accent-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                          {item.badge}
                        </Text>
                      </View>
                    ) : undefined
                  }
                />
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}
