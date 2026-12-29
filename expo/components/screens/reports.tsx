import { Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField } from "@/components/native/DateField";
import { SegmentedControl } from "@/components/native/SegmentedControl";
import { Toggle } from "@/components/native/Toggle";
import { ListSkeleton, LoadFailed, ScreenTitle, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import {
  FIRST_YEAR, LAST_YEAR, barSize, dayDate, isoDay, periodProblem, type ReportFigures, type ReportProjectCard, type ReportQuery, reportFigures, reportKey, scaleLabel, wholeYear, yearRange,
} from "@/lib/reports";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useReport } from "@/lib/use-report";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };
const CHART = 132;
const BASIS = [
  { label: "Billed", value: "billed" as const },
  { label: "Cash", value: "cash" as const },
];

/** Label over value, the way every figure on the report is set. */
function Figure({ label, value, strong, note }: { label: string; value: string; strong?: boolean; note?: string | null }) {
  return (
    <View className="gap-inline">
      <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
        {label}
      </Text>
      <Text className={cn("font-mono text-[15px] leading-[20px]", strong ? "text-primary" : "text-foreground")} style={mono}>
        {value}
      </Text>
      {note ? <Text variant="caption">{note}</Text> : null}
    </View>
  );
}

function Lines({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <View className="gap-stack">
      {rows.map((row) => (
        <View key={row.label} className="flex-row items-baseline gap-item">
          <Text variant="caption" className="flex-1">
            {row.label}
          </Text>
          <Text className="font-mono text-[13px] leading-[18px]" style={mono}>
            {row.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Income beside costs, month by month, with the figures themselves one tap away. */
function MonthlyChart({ chart }: { chart: NonNullable<ReportFigures["chart"]> }) {
  const [open, setOpen] = useState(false);
  const wide = chart.months.length > 12;
  const columns = chart.months.map((month) => (
    <View key={month.month} className={cn("items-center gap-inline", wide ? "w-[28px]" : "flex-1")}>
      <View className="flex-row items-end gap-[2px]" style={{ height: CHART }}>
        <View className="w-[8px] rounded-t-[3px] bg-sky-600 dark:bg-sky-400" style={{ height: barSize(month.income, chart.max, CHART) }} />
        <View className="w-[8px] rounded-t-[3px] bg-accent" style={{ height: barSize(month.costs, chart.max, CHART) }} />
      </View>
      <Text className="text-[11px] leading-[14px] text-muted-foreground" style={mono}>
        {month.tick}
      </Text>
    </View>
  ));
  return (
    <View className="mx-margin gap-item rounded-card bg-card p-inset">
      <View className="flex-row items-baseline gap-item">
        <Text accessibilityRole="header" className="flex-1 font-body-semibold">
          {chart.title}
        </Text>
        <Text variant="caption" style={mono}>
          {chart.max > 0 ? `Tallest bar ${scaleLabel(chart.max)}` : "Nothing in this period"}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${chart.title}: ${chart.incomeLabel} and ${chart.costsLabel} for each month. The figures are listed under Show monthly figures.`}
      >
        {wide ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.inline }}>
            {columns}
          </ScrollView>
        ) : (
          <View className="flex-row gap-inline">{columns}</View>
        )}
      </View>
      <View className="flex-row flex-wrap gap-item">
        <View className="flex-row items-center gap-inline">
          <View className="h-[10px] w-[10px] rounded-[3px] bg-sky-600 dark:bg-sky-400" />
          <Text variant="caption">{chart.incomeLabel}</Text>
        </View>
        <View className="flex-row items-center gap-inline">
          <View className="h-[10px] w-[10px] rounded-[3px] bg-accent" />
          <Text variant="caption">{chart.costsLabel}</Text>
        </View>
      </View>
      <Button variant="tinted" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)}>
        {open ? "Hide monthly figures" : "Show monthly figures"}
      </Button>
      {open ? (
        <View className="gap-item">
          {chart.months.map((month) => (
            <View key={month.month} className="gap-inline">
              <Text className="font-body-semibold text-[15px] leading-[20px]">{month.name}</Text>
              <Lines
                rows={[
                  { label: chart.incomeLabel, value: month.incomeText },
                  { label: chart.costsLabel, value: month.costsText },
                ]}
              />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** One project: its period results and unbilled work up front, the plan comparison behind View details. */
function ProjectCard({ project, onOpen, onFinishing }: { project: ReportProjectCard; onOpen?: (() => void) | undefined; onFinishing: () => void }) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  return (
    <View className="mx-margin gap-item rounded-card bg-card p-inset">
      {onOpen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${project.name}, open this project's report`}
          onPress={onOpen}
          className="min-h-[44px] flex-row items-center gap-item rounded-control active:bg-secondary"
        >
          <Text className="flex-1 font-body-semibold text-primary">{project.name}</Text>
          <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} style={{ width: 16, height: 16 }} />
        </Pressable>
      ) : (
        <Text accessibilityRole="header" className="font-body-semibold">
          {project.name}
        </Text>
      )}
      <View className="flex-row flex-wrap gap-y-item">
        {project.summary.map((item) => (
          <View key={item.key} className={cn("pr-item", item.key === "remaining-profit" ? "w-full" : "w-1/2")}>
            <Figure label={item.label} value={item.value} strong={item.emphasis} note={item.note} />
          </View>
        ))}
      </View>
      {project.gapAction ? (
        <Button variant="tinted" onPress={onFinishing}>
          {project.gapAction}
        </Button>
      ) : null}
      {project.mismatch ? (
        <View accessibilityRole="alert" className="gap-stack rounded-control bg-amber-100 p-item dark:bg-amber-950">
          <Text className="font-body-semibold text-amber-900 dark:text-amber-300">{project.mismatch.title}</Text>
          <Text className="text-[15px] leading-[20px]">{project.mismatch.text}</Text>
          <Lines rows={project.mismatch.rows} />
          <Text variant="caption">{project.mismatch.footnote}</Text>
        </View>
      ) : null}
      <Button variant="ghost" accessibilityLabel={`${open ? "Hide details" : "View details"}, ${project.name}`} accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)}>
        {open ? "Hide details" : "View details"}
      </Button>
      {open ? (
        <View className="gap-item">
          <Button variant="tinted" accessibilityLabel={`Finishing costs, ${project.name}`} onPress={onFinishing}>
            Finishing costs
          </Button>
          {project.details.baselineNote ? <Text variant="caption">{project.details.baselineNote}</Text> : null}
          {project.details.comparisons.map((item) => (
            <View key={item.key} className="gap-stack">
              <View>
                <Text className="font-body-semibold text-[15px] leading-[20px]">{item.title}</Text>
                {item.note ? <Text variant="caption">{item.note}</Text> : null}
              </View>
              <Lines rows={item.rows} />
            </View>
          ))}
          <Lines rows={project.details.agreement} />
          <Text variant="caption">{project.details.footnote}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * The website's Yearly reporting, for the company or for one project: the year or custom dates, Billed or Cash,
 * pending orders in the forecast, the five headline figures, the monthly chart and each project's breakdown.
 */
export function ReportsScreen({ projectId, opening }: { projectId?: string; opening?: ReportQuery | null }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const [period, setPeriod] = useState(() => (opening ? { start: opening.start, end: opening.end } : yearRange(new Date().getFullYear())));
  const [custom, setCustom] = useState(() => wholeYear(period.start, period.end) === null);
  const [basis, setBasis] = useState<"billed" | "cash">(opening?.basis ?? "billed");
  const [pending, setPending] = useState(opening?.pending ?? false);
  const [help, setHelp] = useState(false);

  const problem = periodProblem(period.start, period.end);
  const query: ReportQuery | null = problem ? null : { ...period, basis, pending, ...(projectId ? { projectId } : {}) };
  const { report, earlier, failure, busy, refreshing, reload } = useReport(query);
  const shown = report ?? earlier;
  const figures = reportFigures(shown, { basis, pending });
  const q = query ? reportKey(query) : "";
  const year = Number(period.start.slice(0, 4));

  const step = (by: number) => {
    const next = Math.min(LAST_YEAR, Math.max(FIRST_YEAR, year + by));
    tick();
    setPeriod(yearRange(next));
  };
  const finishing = (id: string) => router.push({ pathname: "/report-finishing/[projectId]", params: { projectId: id, q } });

  const header = (
    <View className="gap-item pb-item">
      <View className="px-margin">
        <ScreenTitle {...(shown ? { eyebrow: shown.eyebrow } : {})}>Yearly reporting</ScreenTitle>
        {shown?.projectName ? <Text className="font-body-semibold">{shown.projectName}</Text> : null}
        <Text className="mt-inline text-muted-foreground">What you billed, what you collected, and the work still left to bill.</Text>
      </View>

      <View className="mx-margin gap-item rounded-card bg-card p-inset">
        {custom ? (
          <View>
            <DateField label="Start date" value={dayDate(period.start)} onChange={(date) => setPeriod((value) => ({ ...value, start: isoDay(date) }))} />
            <DateField label="End date" value={dayDate(period.end)} onChange={(date) => setPeriod((value) => ({ ...value, end: isoDay(date) }))} />
          </View>
        ) : (
          <View className="flex-row items-center gap-item">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous year"
              disabled={year <= FIRST_YEAR}
              onPress={() => step(-1)}
              className="min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary active:bg-muted"
            >
              <SymbolView {...symbolProps("chevron.left")} size={18} tintColor={colors.foreground} style={{ width: 18, height: 18 }} />
            </Pressable>
            <View className="flex-1 items-center" accessible accessibilityLabel={`Reporting year ${year}`}>
              <Text variant="caption">Reporting year</Text>
              <Text className="font-mono text-[22px] leading-[28px]" style={mono}>
                {String(year)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next year"
              disabled={year >= LAST_YEAR}
              onPress={() => step(1)}
              className="min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary active:bg-muted"
            >
              <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={colors.foreground} style={{ width: 18, height: 18 }} />
            </Pressable>
          </View>
        )}
        <Toggle
          label="Custom dates"
          value={custom}
          onChange={(value) => {
            setCustom(value);
            // Back to a year: the one the custom range started in.
            if (!value) setPeriod(yearRange(Math.min(LAST_YEAR, Math.max(FIRST_YEAR, year))));
          }}
        />
        {problem ? (
          <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        <View accessibilityLabel="Reporting basis">
          <SegmentedControl options={BASIS} value={basis} onChange={setBasis} />
        </View>
        <Toggle
          label={shown?.pendingSwitch.label ?? "Include pending orders in forecast"}
          detail={shown?.pendingSwitch.detail ?? "Optional, unapproved work. This never changes billed income, cash or profit."}
          value={pending}
          onChange={setPending}
        />
      </View>

      {busy && shown && !refreshing ? (
        <View accessibilityLabel="Updating the report" accessibilityLiveRegion="polite" className="flex-row items-center justify-center gap-stack">
          <ActivityIndicator color={colors.mutedForeground} />
          <Text variant="caption">Updating the report</Text>
        </View>
      ) : null}
      {!shown && !failure && !problem ? (
        <View className="px-margin">
          <ListSkeleton label="Loading the report" />
        </View>
      ) : null}
      {failure && !report ? (
        <View className="px-margin">
          <LoadFailed message={failure.message} onRetry={failure.canRetry ? () => void reload("auto") : undefined} />
        </View>
      ) : null}

      {shown?.access ? (
        <View className="mx-margin gap-stack rounded-card bg-card p-inset">
          <Text accessibilityRole="header" className="font-body-semibold">
            {shown.access.title}
          </Text>
          <Text className="text-muted-foreground">{shown.access.text}</Text>
        </View>
      ) : null}

      {shown && figures ? (
        <View className={cn("gap-item", !report && "opacity-60")}>
          {figures.kpis.map((kpi) => (
            <Pressable
              key={kpi.key}
              accessibilityRole="button"
              accessibilityLabel={`${kpi.label}, ${kpi.value}`}
              accessibilityHint="Shows this figure project by project"
              disabled={!report}
              onPress={() => router.push({ pathname: "/report-kpi/[metric]", params: { metric: kpi.key, q } })}
              className="mx-margin min-h-[64px] flex-row items-center gap-item rounded-card bg-card p-inset active:bg-secondary"
            >
              <View className="flex-1 gap-inline">
                <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                  {kpi.label}
                </Text>
                <Text className="font-mono text-[22px] leading-[28px]" style={mono}>
                  {kpi.value}
                </Text>
                <Text variant="caption">{kpi.subtitle}</Text>
                {kpi.note ? (
                  <Text variant="caption" className="text-amber-800 dark:text-amber-300">
                    {kpi.note}
                  </Text>
                ) : null}
              </View>
              <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={colors.mutedForeground} style={{ width: 16, height: 16 }} />
            </Pressable>
          ))}
          <View className="mx-margin gap-item rounded-card bg-card p-inset">
            {figures.strip.map((item) => (
              <Figure key={item.label} label={item.label} value={item.value} />
            ))}
          </View>
          {shown.emptyText ? <Text className="px-margin text-muted-foreground">{shown.emptyText}</Text> : null}
          {figures.chart ? <MonthlyChart chart={figures.chart} /> : null}
          {figures.projects.length ? (
            <View>
              <SectionTitle>Project breakdown</SectionTitle>
              <Text variant="caption" className="px-margin">
                {shown.breakdownNote}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const footer =
    shown && figures ? (
      <View className="mx-margin mt-item gap-item rounded-card bg-card p-inset">
        <Button variant="ghost" accessibilityState={{ expanded: help }} onPress={() => setHelp((value) => !value)}>
          {help ? "Hide how to read this report" : "How to read this report"}
        </Button>
        {help
          ? shown.howToRead.map((text) => (
              <Text key={text} className="text-[15px] leading-[20px] text-muted-foreground">
                {text}
              </Text>
            ))
          : null}
      </View>
    ) : undefined;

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
        data={figures?.projects ?? []}
        keyExtractor={(project) => project.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void reload("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        renderItem={({ item }) => (
          <View className={cn(!report && "opacity-60")}>
            <ProjectCard
              project={item}
              onOpen={projectId || !query ? undefined : () => router.push({ pathname: "/reports/[projectId]", params: { projectId: item.id, q: reportKey({ ...query, projectId: item.id }) } })}
              onFinishing={() => finishing(item.id)}
            />
          </View>
        )}
      />
    </>
  );
}
