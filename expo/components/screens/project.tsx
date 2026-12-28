import { Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListRow, LoadFailed, RowSeparator, SectionTitle, WaitingRow } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { getProject, getToday } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { statusTitle, waitingSections } from "@/lib/waiting";

/** One project: where it is, what is waiting on the person's company there, and who else is on it. */
export function ProjectScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(async () => {
    const [project, today] = await Promise.all([
      getProject({ id }),
      // What is waiting is a courtesy here; the project still opens without it.
      getToday().catch(() => null),
    ]);
    return { project, waiting: today ? today.items.filter((item) => item.projectId === id) : null };
  }, [id]);
  const { load, refreshing, refresh } = useLoad(
    fetcher,
    "Couldn't load this project. Check your connection.",
    "This project isn't available to your account.",
  );
  const project = load.state === "ready" ? load.data.project : null;
  const waiting = load.state === "ready" ? load.data.waiting : null;
  const where = project ? [project.street, project.place].filter(Boolean).join(", ") : "";
  const facts = project
    ? [
        { label: "Status", value: statusTitle(project.status) },
        ...(project.kind ? [{ label: "Type", value: project.kind }] : []),
        ...(project.role ? [{ label: "Your company's part", value: project.role }] : []),
      ]
    : [];

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "Projects",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
        }}
      />
      <ScrollView
        className="flex-1 bg-background"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: insets.bottom + space.group }]}
      >
        <View className="px-margin">
          {load.state === "loading" ? (
            <View accessibilityLabel="Loading this project" className="gap-item">
              <View className="h-[40px] w-3/4 rounded-control bg-muted" />
              <View className="h-[18px] w-1/2 rounded-control bg-muted" />
              <View className="mt-group h-[56px] rounded-control bg-muted" />
              <View className="h-[56px] rounded-control bg-muted" />
            </View>
          ) : null}
          {load.state === "failed" ? (
            <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
          ) : null}
          {project ? (
            <View>
              <Text accessibilityRole="header" className="font-heading-heavy text-[40px] uppercase leading-[48px]">
                {project.name}
              </Text>
              {where ? <Text className="mt-inline text-muted-foreground">{where}</Text> : null}
            </View>
          ) : null}
        </View>

        {project && waiting ? (
          <View>
            <SectionTitle>Waiting on you</SectionTitle>
            {waiting.length === 0 ? (
              <Text className="px-margin text-muted-foreground">Nothing on this project is waiting on your company.</Text>
            ) : (
              waitingSections(waiting)
                .flatMap((section) => section.data)
                .map((item, index) => (
                  <View key={`${item.kind}:${item.id}`}>
                    {index > 0 ? <RowSeparator /> : null}
                    <WaitingRow item={item} showProject={false} />
                  </View>
                ))
            )}
          </View>
        ) : null}

        {project ? (
          <View>
            <SectionTitle>Money</SectionTitle>
            <ListRow
              title="Invoices"
              detail="Approve, reject and record payments"
              opens="screen"
              label="Invoices on this project"
              onPress={() => router.push({ pathname: "/invoices/[projectId]", params: { projectId: project.id } })}
            />
          </View>
        ) : null}

        {project ? (
          <View>
            <SectionTitle>About</SectionTitle>
            {facts.map((fact, index) => (
              <View key={fact.label}>
                {index > 0 ? <RowSeparator /> : null}
                <View className="min-h-[44px] flex-row items-center gap-item px-margin py-item">
                  <Text className="flex-1 text-muted-foreground">{fact.label}</Text>
                  <Text className="font-body-semibold">{fact.value}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {project && project.companies.length > 0 ? (
          <View>
            <SectionTitle>Companies on this project</SectionTitle>
            {project.companies.map((company, index) => (
              <View key={company.id}>
                {index > 0 ? <RowSeparator /> : null}
                <View className="min-h-[56px] justify-center px-margin py-item">
                  <Text className="font-body-semibold">{company.name}</Text>
                  {company.role || company.isMine ? (
                    <Text variant="caption">
                      {[company.role, company.isMine ? "your company" : null].filter(Boolean).join(", ")}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {project ? (
          <View className="px-margin pt-pause">
            <Button variant="tinted" onPress={() => void WebBrowser.openBrowserAsync(project.url)}>
              Open full project on the website
            </Button>
            <Text variant="caption" className="mt-stack">
              Budgets, purchase orders and Field Reports for this project are on the website for now.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </>
  );
}
