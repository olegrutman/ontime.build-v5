import { Stack, useRouter } from "expo-router";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed, RowSeparator, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { readable } from "@/lib/layout";
import { parseReportKey, reportFigures, reportKey } from "@/lib/reports";
import { space, useThemeColors } from "@/lib/theme";
import { useReport } from "@/lib/use-report";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

/** One headline of the report, project by project, on the report's own basis and pending setting. */
export function ReportKpiScreen({ metric, q }: { metric: string; q: string | undefined }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const query = parseReportKey(q);
  const { report, failure, refreshing, reload } = useReport(query);
  const kpi = reportFigures(report, query)?.kpis.find((item) => item.key === metric) ?? null;
  const missing = !query || (report && !kpi);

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
      <FlatList
        className="flex-1 bg-background"
        data={kpi?.rows ?? []}
        keyExtractor={(row) => row.projectId}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void reload("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}
        ItemSeparatorComponent={RowSeparator}
        ListHeaderComponent={
          <View className="gap-item px-margin pb-item">
            <ScreenTitle {...(report ? { eyebrow: report.eyebrow } : {})}>{kpi?.label ?? "Report"}</ScreenTitle>
            {missing ? <Text className="text-muted-foreground">This figure isn't part of the report. Go back and open it again.</Text> : null}
            {!report && !failure && query ? <ListSkeleton label="Loading the figure" /> : null}
            {failure && !report ? <LoadFailed message={failure.message} onRetry={failure.canRetry ? () => void reload("auto") : undefined} /> : null}
            {kpi ? (
              <>
                <Text className="font-mono text-[28px] leading-[34px]" style={mono}>
                  {kpi.value}
                </Text>
                <Text className="text-muted-foreground">{kpi.intro}</Text>
                {kpi.explainer ? (
                  <Text className="text-[15px] leading-[20px] text-muted-foreground">{kpi.explainer}</Text>
                ) : null}
                <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                  {`Project · ${kpi.column}`}
                </Text>
              </>
            ) : null}
          </View>
        }
        ListFooterComponent={
          kpi ? (
            <View className="mt-item gap-stack px-margin">
              <View className="flex-row items-baseline gap-item rounded-card bg-card p-inset">
                <Text className="flex-1 font-body-semibold">Total · known project values</Text>
                <Text className="font-mono" style={mono}>
                  {kpi.total}
                </Text>
              </View>
              {kpi.unknownNote ? <Text variant="caption">{kpi.unknownNote}</Text> : null}
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const sameProject = query?.projectId === item.projectId;
          const figures = (
            <View className="flex-row items-baseline gap-item">
              <Text className={cn("flex-1 font-body-semibold", !sameProject && "text-primary")}>{item.name}</Text>
              <Text className={cn("font-mono text-[15px] leading-[20px]", item.negative ? "text-destructive" : "text-foreground")} style={mono}>
                {item.value}
              </Text>
            </View>
          );
          return (
            <View className="gap-stack px-margin py-item">
              {sameProject || !query ? (
                figures
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${item.value}`}
                  accessibilityHint="Opens this project's report"
                  onPress={() => router.push({ pathname: "/reports/[projectId]", params: { projectId: item.projectId, q: reportKey({ ...query, projectId: item.projectId }) } })}
                  className="min-h-[44px] justify-center rounded-control active:bg-secondary"
                >
                  {figures}
                </Pressable>
              )}
              {item.detail ? <Text variant="caption">{item.detail}</Text> : null}
              {item.note ? <Text variant="caption">{item.note}</Text> : null}
              {item.action ? (
                <Button
                  variant="tinted"
                  accessibilityLabel={`${item.action}, ${item.name}`}
                  onPress={() => router.push({ pathname: "/report-finishing/[projectId]", params: { projectId: item.projectId, q: q ?? "" } })}
                >
                  {item.action}
                </Button>
              ) : null}
            </View>
          );
        }}
      />
    </>
  );
}
