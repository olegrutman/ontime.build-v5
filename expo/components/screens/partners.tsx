import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, SectionList, View } from "react-native";

import { Choice } from "@/components/choice";
import { SearchBox } from "@/components/drawn-list";
import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed, RowSeparator, SectionTitle } from "@/components/screen-parts";
import { Text } from "@/components/ui/Text";
import { getPartners } from "@/lib/api.gen";
import { filterPartners, partnerCount } from "@/lib/company";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** The website's Partner Directory: every company and person worked with on projects, grouped by kind, with a filter. */
export function PartnersScreen() {
  const colors = useThemeColors();
  const { load, refreshing, refresh } = useLoad(getPartners, "Couldn't load your partners. Check your connection.");
  const data = load.state === "ready" ? load.data : null;
  const [tab, setTab] = useState<"companies" | "people">("companies");
  const [query, setQuery] = useState("");
  const groups = useMemo(() => (data ? filterPartners(data[tab], query) : []), [data, tab, query]);
  const none = data ? partnerCount(data.companies) + partnerCount(data.people) === 0 : false;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: true, title: "", headerBackTitle: "More", headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.primary }} />
      <SectionList
        className="flex-1 bg-background"
        sections={groups.map((group) => ({ title: group.label, data: group.rows }))}
        keyExtractor={(row) => row.key}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}
        ListHeaderComponent={
          <View>
            <View className="px-margin">
              <Text accessibilityRole="header" className="font-heading text-[32px] uppercase leading-[34px]">
                Partners
              </Text>
              <Text variant="caption" className="mt-inline text-[15px] leading-[20px]">
                Everyone you've worked with on projects
              </Text>
              {load.state === "loading" ? <ListSkeleton label="Loading your partners" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            </View>
            {data && !none ? (
              <View>
                <SearchBox value={query} onChange={setQuery} placeholder="Name, email, code or project" label="Filter partners" />
                <View accessibilityRole="radiogroup" accessibilityLabel="Show" className="flex-row gap-stack px-margin pt-item">
                  <Choice label={`Companies · ${partnerCount(data.companies)}`} selected={tab === "companies"} onPress={() => setTab("companies")} />
                  <Choice label={`People · ${partnerCount(data.people)}`} selected={tab === "people"} onPress={() => setTab("people")} />
                </View>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          data ? (
            <View className="px-margin pt-group">
              <Text>{none ? "No project collaborators yet." : tab === "companies" ? "No companies match your search." : "No people match your search."}</Text>
              {none ? <Text variant="caption" className="mt-inline">Partners will appear here once you work together on projects.</Text> : null}
            </View>
          ) : undefined
        }
        renderSectionHeader={({ section }) => <SectionTitle>{`${section.title} · ${section.data.length}`}</SectionTitle>}
        ItemSeparatorComponent={RowSeparator}
        renderItem={({ item }) => (
          <View accessible accessibilityLabel={[item.name, item.tag, item.detail, item.last, item.projects].filter(Boolean).join(", ")} className="min-h-[64px] flex-row items-center gap-item px-margin py-item">
            <View className="flex-1 gap-inline">
              <View className="flex-row flex-wrap items-center gap-stack">
                <Text className="font-body-semibold">{item.name}</Text>
                {item.tag ? <Pill>{item.tag}</Pill> : null}
              </View>
              {item.detail ? <Text variant="caption">{item.detail}</Text> : null}
              {item.last ? <Text variant="caption">{item.last}</Text> : null}
            </View>
            <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground">{item.projects}</Text>
          </View>
        )}
      />
    </KeyboardAvoidingView>
  );
}
