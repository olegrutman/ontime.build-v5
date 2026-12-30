import { Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppTabBar } from "@/components/app-tab-bar";
import { DrawnRow, FilterChips, GroupTitle, ListTop, SearchBox } from "@/components/drawn-list";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listProjectFieldReports } from "@/lib/api.gen";
import { FIELD_REPORT_GROUPS, fieldReportGroup, groupRows, hoursShort, markTone, WAITING } from "@/lib/drawn-list";
import { filterFieldReports, reportDay, reportTone } from "@/lib/field-reports";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { sectionIcon } from "@/lib/project-sections";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

/** A project's Field Reports as drawn: search and status chips on top, what waits on the company grouped first, today's figures at the end, the bottom bar beneath. */
export function ProjectFieldReportsScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listProjectFieldReports({ id: projectId, today: localDay() }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the Field Reports. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All reports");
  const reports = data?.reports ?? [];
  const shown = filterFieldReports(reports, filter, query);
  const sections = groupRows(shown, FIELD_REPORT_GROUPS, fieldReportGroup);
  const icon = sectionIcon("daily-reports");

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} className="bg-background">
      <Stack.Screen options={{ headerShown: false }} />
      <SectionList
        className="flex-1 bg-background"
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: insets.top + space.stack, paddingBottom: space.group }]}
        ListHeaderComponent={
          <View>
            <View className="px-margin">
              <ListTop projectId={projectId} projectName={data?.project.name ?? null} title="Field Reports" />
              {load.state === "loading" ? <ListSkeleton label="Loading the Field Reports" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
              {data && reports.length === 0 ? (
                <Text className="mt-group text-muted-foreground">
                  {data.start ? "No Field Reports on this project yet. Start today's with the amber + button below." : "No Field Reports yet. Released field updates will appear here."}
                </Text>
              ) : null}
            </View>
            {data && reports.length > 0 ? <SearchBox value={query} onChange={setQuery} placeholder="Search crew or report" label="Search Field Reports" /> : null}
            {data && reports.length > 0 ? <FilterChips label="Report status" tabs={data.filters} chosen={filter} onPick={setFilter} /> : null}
            {reports.length > 0 && shown.length === 0 ? (
              <View className="gap-item px-margin pt-margin">
                <Text className="text-muted-foreground">{query.trim() ? `Nothing here matches "${query.trim()}".` : "No reports with this status."}</Text>
                <Button
                  variant="tinted"
                  onPress={() => {
                    setQuery("");
                    setFilter("All reports");
                  }}
                >
                  Show all reports
                </Button>
              </View>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => <GroupTitle title={section.title} count={section.data.length} waiting={section.key === WAITING} />}
        renderItem={({ item, index, section }) => (
          <DrawnRow
            icon={icon}
            title={item.title}
            detail={[reportDay(item.date), item.company].join(" · ")}
            value={hoursShort(item.hours)}
            mark={item.status}
            tone={markTone(item.yourMove, reportTone(item.status))}
            first={index === 0}
            last={index === section.data.length - 1}
            label={[reportDay(item.date), item.company, item.status, item.title, item.yourMove ? "Waiting on you" : null].filter(Boolean).join(", ")}
            hint={item.action}
            onPress={() => router.push({ pathname: "/field-report/[id]", params: { id: item.id } })}
          />
        )}
        ListFooterComponent={
          data ? (
            <View className="pt-margin">
              <View className="flex-row flex-wrap gap-stack px-margin">
                {data.tiles.map((tile) => (
                  <View key={tile.label} className="min-w-[45%] flex-1 rounded-card bg-card p-item">
                    <Text variant="caption" className="font-body-semibold uppercase tracking-wide" numberOfLines={2}>
                      {tile.label}
                    </Text>
                    <Text className={cn("mt-inline font-mono text-[22px] leading-[28px]", tile.alert ? "text-amber-800 dark:text-amber-300" : "text-foreground")} style={mono}>
                      {tile.value}
                    </Text>
                    <Text variant="caption" numberOfLines={2}>
                      {tile.sub}
                    </Text>
                  </View>
                ))}
              </View>
              <View className="px-margin pt-margin">
                <Text variant="caption">Daily summary, the printable Summary report and report requests are on the website for now.</Text>
                <Button variant="ghost" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(data.url)}>
                  Open on the website
                </Button>
              </View>
            </View>
          ) : undefined
        }
      />
      <AppTabBar active="projects" projectId={projectId} />
    </KeyboardAvoidingView>
  );
}
