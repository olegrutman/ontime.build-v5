import { Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { listProjectFieldReports, startFieldReport } from "@/lib/api.gen";
import { countText, type FieldReportRow, filterFieldReports, reportDay, reportTone } from "@/lib/field-reports";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

/** One report as the website's card: its day and status, who reported, the headline, counts, and the one next step. */
function ReportCard({ report, onPress }: { report: FieldReportRow; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[reportDay(report.date), report.company, report.status, report.title, report.yourMove ? "Your move" : null].filter(Boolean).join(", ")}
      accessibilityHint={report.action}
      onPress={onPress}
      className="mx-margin gap-stack rounded-card bg-card p-inset active:bg-secondary"
    >
      <View className="flex-row flex-wrap items-center gap-inline">
        <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
          {reportDay(report.date)}
        </Text>
        <Pill tone={reportTone(report.status)}>{report.status}</Pill>
        {report.yourMove ? <Pill tone="amber">Your move</Pill> : null}
      </View>
      <Text variant="caption" className="font-body-semibold">
        {report.company}
      </Text>
      <Text className="font-heading text-[22px] leading-[28px]" numberOfLines={3}>
        {report.title}
      </Text>
      <Text variant="caption">{[countText(report.itemCount, "field update"), `${report.hours} h`, countText(report.photoCount, "photo")].join(" · ")}</Text>
      <Text className="font-body-semibold text-[15px] leading-[20px] text-primary">{report.action}</Text>
    </Pressable>
  );
}

/** A project's Field Reports as on the website: today's four figures, status tabs, search, and each company's report. */
export function ProjectFieldReportsScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listProjectFieldReports({ id: projectId, today: localDay() }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the Field Reports. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All reports");
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const reports = data?.reports ?? [];
  const shown = filterFieldReports(reports, filter, query);
  const open = (id: string) => router.push({ pathname: "/field-report/[id]", params: { id } });

  const start = async () => {
    if (starting) return;
    setProblem(null);
    if (data?.draftId) return open(data.draftId);
    setStarting(true);
    try {
      const started = await startFieldReport({ id: projectId, today: localDay() });
      open(started.id);
    } catch (error) {
      setProblem(decisionFailure(error, "The report didn't start. Check your connection and try again."));
    } finally {
      setStarting(false);
    }
  };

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
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (data?.start ? 0 : insets.bottom) + space.group }]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        ListHeaderComponent={
          <View className="pb-item">
            <View className="px-margin">
              <ScreenTitle {...(data ? { eyebrow: data.project.name } : {})}>Field Reports</ScreenTitle>
              <Text variant="caption">Each company records its work, hours, photos and material needs once.</Text>
              {load.state === "loading" ? <ListSkeleton label="Loading the Field Reports" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            </View>
            {data ? (
              <View className="flex-row flex-wrap gap-stack px-margin pt-item">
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
            ) : null}
            {data && reports.length === 0 ? (
              <View className="gap-item px-margin pt-group">
                <Text className="text-muted-foreground">
                  {data.start ? "No Field Reports on this project yet. Start today's below." : "No Field Reports yet. Released field updates will appear here."}
                </Text>
              </View>
            ) : null}
            {data && reports.length > 0 ? (
              <>
                <View className="px-margin pt-item">
                  <Input
                    className="bg-card"
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search crew or report"
                    accessibilityLabel="Search Field Reports"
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
                  accessibilityLabel="Report status"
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
          reports.length > 0 ? (
            <View className="gap-item px-margin pt-item">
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
          ) : undefined
        }
        ListFooterComponent={
          data ? (
            <View className="px-margin pt-group">
              <Text variant="caption">Daily summary, the printable Summary report and report requests are on the website for now.</Text>
              <Button variant="ghost" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(data.url)}>
                Open on the website
              </Button>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => <ReportCard report={item} onPress={() => open(item.id)} />}
      />
      {data?.start ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="gap-item px-margin pt-item">
            {problem ? (
              <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                {problem}
              </Text>
            ) : null}
            {starting ? (
              <View accessibilityLabel="Starting the report" className="min-h-[44px] items-center justify-center">
                <ActivityIndicator color={colors.mutedForeground} />
              </View>
            ) : (
              <Button variant="accent" onPress={() => void start()}>
                {data.draftId ? "Continue today's report" : data.start}
              </Button>
            )}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
