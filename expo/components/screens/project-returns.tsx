import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppTabBar } from "@/components/app-tab-bar";
import { DrawnRow, FilterChips, GroupTitle, ListTop } from "@/components/drawn-list";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listProjectReturns } from "@/lib/api.gen";
import { groupRows, RETURN_GROUPS, returnGroup } from "@/lib/drawn-list";
import { readable } from "@/lib/layout";
import { sectionIcon } from "@/lib/project-sections";
import { filterReturns, returnCardLine, returnTone } from "@/lib/returns";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** A project's material returns as drawn: the status chips on top, each return as a row under how far along it is, the bottom bar beneath. */
export function ProjectReturnsScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listProjectReturns({ id: projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the returns. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [filter, setFilter] = useState("all");
  const returns = data?.returns ?? [];
  const shown = filterReturns(returns, filter);
  const sections = groupRows(shown, RETURN_GROUPS, returnGroup);
  const icon = sectionIcon("returns");

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: false }} />
      <SectionList
        className="flex-1 bg-background"
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: insets.top + space.stack, paddingBottom: space.group }]}
        ListHeaderComponent={
          <View>
            <View className="px-margin">
              <ListTop projectId={projectId} projectName={data?.project.name ?? null} title="Returns" />
              {load.state === "loading" ? <ListSkeleton label="Loading the returns" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
              {data && returns.length === 0 ? (
                <View className="mt-group gap-inline">
                  <Text className="font-body-semibold">No returns yet</Text>
                  <Text className="text-muted-foreground">
                    {data.canCreate ? "Send delivered material back to a supplier with the amber + button below." : "Returns for this project will appear here once one is sent to your company."}
                  </Text>
                </View>
              ) : null}
            </View>
            {data && returns.length > 0 ? <FilterChips label="Return status" tabs={data.filters} chosen={filter} onPick={setFilter} /> : null}
            {returns.length > 0 && shown.length === 0 ? (
              <View className="gap-item px-margin pt-margin">
                <Text className="text-muted-foreground">No returns with this status.</Text>
                <Button variant="tinted" onPress={() => setFilter("all")}>
                  Show all returns
                </Button>
              </View>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => <GroupTitle title={section.title} count={section.data.length} waiting={false} />}
        renderItem={({ item, index, section }) => (
          <DrawnRow
            icon={icon}
            title={item.reasonLine}
            detail={[item.number, returnCardLine(item), item.urgency && item.urgency !== "Standard" ? item.urgency : null].filter(Boolean).join(" · ")}
            value={item.credit}
            mark={item.statusLabel}
            tone={returnTone(item.tone)}
            first={index === 0}
            last={index === section.data.length - 1}
            dimmed={section.key === "closed"}
            label={[item.number, item.statusLabel, item.reasonLine, returnCardLine(item), item.urgency, item.credit].filter(Boolean).join(", ")}
            hint="Opens the return"
            onPress={() => router.push({ pathname: "/return/[id]", params: { id: item.id } })}
          />
        )}
      />
      <AppTabBar active="projects" projectId={projectId} />
    </View>
  );
}
