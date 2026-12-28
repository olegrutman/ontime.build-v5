import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";

import { BAR, Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { listProjects } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { shortMoney, signedPercent } from "@/lib/money";
import {
  filterProjects,
  healthTone,
  startingFilter,
  STATUS_FILTERS,
  statusCount,
  statusPill,
  type ProjectCard,
  type StatusFilter,
} from "@/lib/projects-view";
import { symbolProps } from "@/lib/symbols";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };

function Cell({ label, value, note, tone = "ink" }: { label: string; value: string; note?: string | undefined; tone?: "ink" | "muted" | "pos" | "neg" }) {
  const ink =
    tone === "pos" ? "text-emerald-700 dark:text-emerald-300" : tone === "neg" ? "text-destructive" : tone === "muted" ? "text-muted-foreground" : "text-foreground";
  return (
    <View className="flex-1">
      <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
        {label}
      </Text>
      <Text className={cn("font-mono text-[15px] leading-[20px]", ink)} style={mono}>
        {value}
      </Text>
      {note ? (
        <Text className={cn("font-mono text-[13px] leading-[18px]", ink)} style={mono}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

function openNext(project: ProjectCard) {
  const next = project.nextAction;
  if (next?.opens === "order") router.push({ pathname: "/order/[id]", params: { id: next.id } });
  else if (next?.opens === "invoice") router.push({ pathname: "/invoice/[id]", params: { id: next.id } });
  else router.push({ pathname: "/project/[id]", params: { id: project.id } });
}

/** One project, closed to its name, status and unbilled amount; the arrow opens the website card's numbers and next step. */
function ProjectCardRow({ project }: { project: ProjectCard }) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const money = project.money ?? null;
  const tone = money ? healthTone(money.health) : "neutral";
  const next = project.nextAction ?? null;
  return (
    <View className="mx-margin rounded-card bg-card">
      <View className="flex-row items-stretch">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[project.name, statusPill(project.status), money ? `${shortMoney(money.unbilled)} unbilled` : project.place]
            .filter(Boolean)
            .join(", ")}
          accessibilityHint="Opens the project"
          onPress={() => router.push({ pathname: "/project/[id]", params: { id: project.id } })}
          className="min-h-[64px] flex-1 flex-row items-center gap-item rounded-card py-item pl-inset active:bg-secondary"
        >
          <View className="flex-1 gap-inline">
            <Text className="font-body-semibold" numberOfLines={2}>
              {project.name}
            </Text>
            <View className="flex-row flex-wrap gap-inline">
              <Pill>{statusPill(project.status)}</Pill>
              {money ? <Pill tone={tone}>{money.healthLabel}</Pill> : null}
            </View>
            {!money && project.place ? <Text variant="caption">{project.place}</Text> : null}
          </View>
          {money ? (
            <View className="items-end">
              <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                Unbilled
              </Text>
              <Text className="font-mono text-[17px] leading-[22px]" style={mono}>
                {shortMoney(money.unbilled)}
              </Text>
            </View>
          ) : null}
        </Pressable>
        {money ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`${open ? "Hide" : "Show"} numbers for ${project.name}`}
            onPress={() => setOpen((value) => !value)}
            className="min-h-[44px] min-w-[48px] items-center justify-center rounded-card active:bg-secondary"
          >
            <SymbolView {...symbolProps(open ? "chevron.up" : "chevron.down")} size={16} tintColor={colors.mutedForeground} style={{ width: 16, height: 16 }} />
          </Pressable>
        ) : null}
      </View>
      {money && open ? (
        <View className="gap-item px-inset pb-inset">
          {money.progressPct != null ? (
            <View>
              <View className="flex-row justify-between">
                <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                  Billed progress
                </Text>
                <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
                  {`${money.progressPct}%`}
                </Text>
              </View>
              <View className="mt-inline h-[6px] overflow-hidden rounded-full bg-muted">
                <View className={cn("h-[6px] rounded-full", BAR[tone])} style={{ width: `${money.progressPct}%` }} />
              </View>
            </View>
          ) : null}
          <View className="flex-row gap-item border-t-hairline border-border pt-item">
            <Cell label={money.contractLabel} value={shortMoney(money.contract)} />
            <Cell
              label="Margin"
              value={money.margin == null ? "—" : shortMoney(money.margin)}
              note={money.marginPct == null ? undefined : signedPercent(money.marginPct)}
              tone={money.margin == null ? "muted" : money.margin >= 0 ? "pos" : "neg"}
            />
            {money.costLabel && money.costs != null ? <Cell label={money.costLabel} value={shortMoney(money.costs)} tone="muted" /> : null}
          </View>
          {next ? (
            <Button variant={next.tone === "neutral" ? "tinted" : "default"} onPress={() => openNext(project)}>
              {next.label}
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Every project of the person's company as the website's cards: search, status tabs, unbilled at a glance. */
export function ProjectsScreen() {
  const padding = useTabScreenPadding();
  const colors = useThemeColors();
  const { load, refreshing, refresh } = useLoad(listProjects, "Couldn't load your projects. Check your connection.");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<StatusFilter | null>(null);
  const projects = load.state === "ready" ? load.data.projects : [];
  const filter = chosen ?? startingFilter(projects);
  const shown = filterProjects(projects, filter, query);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <FlatList
        className="flex-1 bg-background"
        data={shown}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, padding]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        ListHeaderComponent={
          <View className="pb-item">
            <View className="px-margin">
              <ScreenTitle>Projects</ScreenTitle>
              {load.state === "loading" ? <ListSkeleton label="Loading your projects" /> : null}
              {load.state === "failed" ? (
                <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
              ) : null}
              {load.state === "ready" && projects.length === 0 ? (
                <Text className="mt-stack text-muted-foreground">
                  Projects your company creates or is invited to show up here. New projects are set up on the Ontime website.
                </Text>
              ) : null}
              {projects.length > 0 ? (
                <Input
                  className="mt-item bg-card"
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search projects"
                  accessibilityLabel="Search projects"
                  autoCorrect={false}
                  autoCapitalize="none"
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                />
              ) : null}
            </View>
            {projects.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                accessibilityRole="tablist"
                contentContainerClassName="gap-stack px-margin pt-item"
              >
                {STATUS_FILTERS.map((tab) => {
                  const selected = tab.key === filter;
                  const count = statusCount(projects, tab.key);
                  return (
                    <Pressable
                      key={tab.key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${tab.title}, ${count}`}
                      onPress={() => setChosen(tab.key)}
                      className={cn(
                        "min-h-[44px] min-w-[44px] flex-row items-center gap-inline rounded-full px-4",
                        selected ? "bg-primary active:bg-primary/90" : "bg-card active:bg-secondary",
                      )}
                    >
                      <Text className={cn("font-body-semibold text-[15px] leading-[20px]", selected ? "text-primary-foreground" : "text-foreground")}>
                        {tab.title}
                      </Text>
                      <Text
                        className={cn("font-mono text-[13px] leading-[18px]", selected ? "text-primary-foreground" : "text-muted-foreground")}
                        style={mono}
                      >
                        {count}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          projects.length > 0 ? (
            <View className="gap-item px-margin pt-item">
              <Text className="text-muted-foreground">
                {query.trim() ? `No project here matches "${query.trim()}".` : "No projects with this status."}
              </Text>
              <Button
                variant="tinted"
                onPress={() => {
                  setQuery("");
                  setChosen("all");
                }}
              >
                Show all projects
              </Button>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => <ProjectCardRow project={item} />}
      />
    </KeyboardAvoidingView>
  );
}
