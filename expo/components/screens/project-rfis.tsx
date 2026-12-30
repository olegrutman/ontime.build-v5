import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppTabBar } from "@/components/app-tab-bar";
import { DrawnRow, FilterChips, GroupTitle, ListTop, SearchBox } from "@/components/drawn-list";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listProjectRfis } from "@/lib/api.gen";
import { groupRows, markTone, RFI_GROUPS, rfiGroup, WAITING } from "@/lib/drawn-list";
import { dayLabel } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { sectionIcon } from "@/lib/project-sections";
import { filterRfis, rfiLine, rfiTone } from "@/lib/rfis";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** A project's RFIs as drawn: search and status chips on top, the questions waiting on the company grouped first, the bottom bar beneath. */
export function ProjectRfisScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listProjectRfis({ id: projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(fetcher, "Couldn't load the RFIs. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const rfis = data?.rfis ?? [];
  const shown = filterRfis(rfis, filter, query);
  const sections = groupRows(shown, RFI_GROUPS, rfiGroup);
  const icon = sectionIcon("rfis");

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
              <ListTop projectId={projectId} projectName={data?.project.name ?? null} title="RFIs" />
              {load.state === "loading" ? <ListSkeleton label="Loading the RFIs" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
              {data && rfis.length === 0 ? (
                <View className="mt-group gap-inline">
                  <Text className="font-body-semibold">No RFIs yet</Text>
                  <Text className="text-muted-foreground">
                    {data.canCreate ? "Ask your project team a question with the amber + button below." : "Questions between the companies on this project will appear here."}
                  </Text>
                </View>
              ) : null}
            </View>
            {data && rfis.length > 0 ? <SearchBox value={query} onChange={setQuery} placeholder="Search by title or number" label="Search RFIs" /> : null}
            {data && rfis.length > 0 ? <FilterChips label="RFI status" tabs={data.filters} chosen={filter} onPick={setFilter} /> : null}
            {rfis.length > 0 && shown.length === 0 ? (
              <View className="gap-item px-margin pt-margin">
                <Text className="text-muted-foreground">{query.trim() ? `Nothing here matches "${query.trim()}".` : "No RFIs with this status."}</Text>
                <Button
                  variant="tinted"
                  onPress={() => {
                    setQuery("");
                    setFilter("ALL");
                  }}
                >
                  Show all RFIs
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
            detail={[item.number, item.toCompany ? `to ${item.toCompany}` : null].filter(Boolean).join(" · ")}
            value={item.dueDate ? `Due ${dayLabel(item.dueDate)}` : item.urgencyLabel}
            mark={item.statusLabel}
            tone={markTone(item.yourMove, rfiTone(item.tone))}
            first={index === 0}
            last={index === section.data.length - 1}
            dimmed={section.key === "closed"}
            label={[item.title, item.number, item.statusLabel, item.urgencyLabel, item.yourMove ? "Waiting on you" : null, rfiLine(item)].filter(Boolean).join(", ")}
            hint="Opens the RFI"
            onPress={() => router.push({ pathname: "/rfi/[id]", params: { id: item.id } })}
          />
        )}
      />
      <AppTabBar active="projects" projectId={projectId} />
    </KeyboardAvoidingView>
  );
}
