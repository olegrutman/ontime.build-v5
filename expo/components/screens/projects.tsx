import { router } from "expo-router";
import { RefreshControl, SectionList, View } from "react-native";

import { ListRow, ListSkeleton, LoadFailed, RowSeparator, ScreenTitle, SectionTitle } from "@/components/screen-parts";
import { Text } from "@/components/ui/Text";
import { listProjects } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { useTabScreenPadding } from "@/lib/tab-screen";
import { useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { projectSections } from "@/lib/waiting";

/** Every project the person's company owns or has joined, running jobs first; a row opens the project. */
export function ProjectsScreen() {
  const padding = useTabScreenPadding();
  const colors = useThemeColors();
  const { load, refreshing, refresh } = useLoad(listProjects, "Couldn't load your projects. Check your connection.");
  const projects = load.state === "ready" ? load.data.projects : [];

  return (
    <SectionList
      className="flex-1 bg-background"
      sections={projectSections(projects)}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
      contentContainerStyle={[readable, padding]}
      ListHeaderComponent={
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
        </View>
      }
      renderSectionHeader={({ section }) => <SectionTitle>{section.title}</SectionTitle>}
      ItemSeparatorComponent={RowSeparator}
      renderItem={({ item }) => (
        <ListRow
          title={item.name}
          detail={item.place ?? item.kind}
          opens="screen"
          label={[item.name, item.place].filter(Boolean).join(", ")}
          onPress={() => router.push({ pathname: "/project/[id]", params: { id: item.id } })}
        />
      )}
    />
  );
}
