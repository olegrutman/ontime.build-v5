import { Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LoadFailed } from "@/components/screen-parts";
import { Text } from "@/components/ui/Text";
import {
  listInvoices,
  listProjectFieldReports,
  listProjectOrders,
  listProjectPurchaseOrders,
  listProjectReturns,
  listProjectRfis,
  getMe,
  listProjects,
  startFieldReport,
} from "@/lib/api.gen";
import { createActions, type CreateAction, type CreateRights } from "@/lib/create-menu";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { mayStartProject } from "@/lib/project-create";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type Project = { id: string; name: string; place: string | null };

function Skeleton({ label }: { label: string }) {
  return (
    <View accessibilityLabel={label} className="gap-item px-margin">
      <View className="h-[64px] rounded-card bg-muted" />
      <View className="h-[64px] rounded-card bg-muted" />
      <View className="h-[64px] rounded-card bg-muted" />
    </View>
  );
}

/** One row of the menu: a picture, what it starts, and one quiet line. */
function Row({ title, detail, picture, busy, onPress }: { title: string; detail: string | null; picture: React.ReactNode; busy?: boolean; onPress: () => void }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy: !!busy }}
      onPress={onPress}
      className="mx-margin min-h-[64px] flex-row items-center gap-item rounded-card bg-card p-inset active:bg-secondary"
    >
      {picture}
      <View className="flex-1">
        <Text className="font-body-semibold">{title}</Text>
        {detail ? <Text variant="caption">{detail}</Text> : null}
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={colors.mutedForeground} style={{ width: 18, height: 18 }} />
    </Pressable>
  );
}

/** What the person may start on one project, read from the same lists that show each "New" button. */
function Actions({ project }: { project: Project }) {
  const router = useRouter();
  const colors = useThemeColors();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const fetcher = useCallback(async (): Promise<CreateRights> => {
    const id = project.id;
    // A list this account can't read simply offers nothing.
    const quiet = <T,>(ask: Promise<T>) => ask.catch(() => null);
    const [orders, reports, purchaseOrders, invoices, rfis, returns] = await Promise.all([
      quiet(listProjectOrders({ id })),
      quiet(listProjectFieldReports({ id, today: localDay() })),
      quiet(listProjectPurchaseOrders({ id })),
      quiet(listInvoices({ projectId: id })),
      quiet(listProjectRfis({ id })),
      quiet(listProjectReturns({ id })),
    ]);
    if (!orders && !reports && !purchaseOrders && !invoices && !rfis && !returns) throw new Error("unreachable");
    return {
      order: orders?.create,
      fieldReport: reports?.start ? { label: reports.start, hasDraft: !!reports.draftId } : null,
      purchaseOrder: purchaseOrders?.create,
      invoice: invoices?.newInvoice?.label,
      scheduleInvoice: invoices?.newScheduleInvoice && !invoices.newScheduleInvoice.blocker ? invoices.newScheduleInvoice.label : null,
      rfi: rfis?.canCreate,
      return: returns?.canCreate,
    };
  }, [project.id]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load what you can start here. Check your connection.");
  const actions = load.state === "ready" ? createActions(load.data) : [];

  const open = async (action: CreateAction) => {
    if (busy) return;
    const params = { projectId: project.id };
    if (action.key === "order") router.replace({ pathname: "/order-new/[projectId]", params });
    else if (action.key === "purchase-order") router.replace({ pathname: "/purchase-order-new/[projectId]", params });
    else if (action.key === "invoice") router.replace({ pathname: "/invoice-new/[projectId]", params });
    else if (action.key === "schedule-invoice") router.replace({ pathname: "/schedule-invoice/[projectId]", params });
    else if (action.key === "rfi") router.replace({ pathname: "/rfi-new/[projectId]", params });
    else if (action.key === "return") router.replace({ pathname: "/return-new/[projectId]", params });
    else {
      setBusy(true);
      setProblem(null);
      try {
        const started = await startFieldReport({ id: project.id, today: localDay() });
        router.replace({ pathname: "/field-report/[id]", params: { id: started.id } });
      } catch (error) {
        setProblem(decisionFailure(error, "The report didn't start. Check your connection and try again."));
        setBusy(false);
      }
    }
  };

  return (
    <FlatList
      className="flex-1 bg-background"
      data={actions}
      keyExtractor={(action) => action.key}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: space.group }]}
      ItemSeparatorComponent={() => <View className="h-[12px]" />}
      ListHeaderComponent={
        <View className="gap-item pb-item">
          <View className="px-margin">
            <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
              {project.name}
            </Text>
            {problem ? <Text className="mt-stack text-destructive">{problem}</Text> : null}
            {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          </View>
          {load.state === "loading" ? <Skeleton label="Loading what you can start" /> : null}
        </View>
      }
      ListEmptyComponent={
        load.state === "ready" ? (
          <Text className="px-margin text-muted-foreground">
            Your account can't start anything on this project from the app. Orders, reports and invoices sent to your company still show up under Today.
          </Text>
        ) : undefined
      }
      renderItem={({ item }) => (
        <Row
          title={item.title}
          detail={item.detail}
          busy={busy && item.key === "field-report"}
          onPress={() => void open(item)}
          picture={
            <View className="h-[44px] w-[44px] items-center justify-center rounded-control bg-accent">
              <SymbolView {...symbolProps(item.icon.sf, { android: item.icon.android })} size={22} tintColor={colors.accentForeground} style={{ width: 22, height: 22 }} />
            </View>
          }
        />
      )}
    />
  );
}

/** Asked first when the create button is pressed outside a project. */
function ProjectPicker({ onPick }: { onPick: (project: Project) => void }) {
  const router = useRouter();
  const colors = useThemeColors();
  const { load, refresh } = useLoad(listProjects, "Couldn't load your projects. Check your connection.");
  // Starting a project is offered to the kinds of company that start them on the website.
  const me = useLoad(getMe, "");
  const canStart = me.load.state === "ready" && mayStartProject(me.load.data.companies[0]?.kind);
  const projects = load.state === "ready" ? load.data.projects.filter((project) => project.status === "active") : [];
  return (
    <FlatList
      className="flex-1 bg-background"
      data={projects}
      keyExtractor={(project) => project.id}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: space.group }]}
      ItemSeparatorComponent={() => <View className="h-[12px]" />}
      ListHeaderComponent={
        <View className="gap-item pb-item">
          <View className="px-margin">
            <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
              Which project?
            </Text>
            {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          </View>
          {load.state === "loading" ? <Skeleton label="Loading your projects" /> : null}
        </View>
      }
      ListFooterComponent={
        canStart ? (
          <View className="gap-item pt-group">
            <Text variant="caption" className="px-margin font-body-semibold uppercase tracking-wide">
              Or start something new
            </Text>
            <Row
              title="New project"
              detail="Name, team, contract and building details"
              onPress={() => router.replace("/project-new")}
              picture={
                <View className="h-[44px] w-[44px] items-center justify-center rounded-control bg-accent">
                  <SymbolView {...symbolProps("plus", { android: "add" })} size={22} tintColor={colors.accentForeground} style={{ width: 22, height: 22 }} />
                </View>
              }
            />
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        load.state === "ready" ? <Text className="px-margin text-muted-foreground">You have no active project to start work on yet.</Text> : undefined
      }
      renderItem={({ item }) => (
        <Row
          title={item.name}
          detail={item.place}
          onPress={() => onPick({ id: item.id, name: item.name, place: item.place })}
          picture={
            <View className="h-[44px] w-[44px] items-center justify-center rounded-control bg-brand dark:bg-secondary">
              <Text className="font-heading text-[18px] leading-[22px] text-accent">{item.name.trim().slice(0, 2).toUpperCase()}</Text>
            </View>
          }
        />
      )}
    />
  );
}

/** The amber create button's sheet: the project first when none is open, then what this person may start on it. */
export function CreateScreen({ projectId }: { projectId: string | null }) {
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<Project | null>(null);
  const fetchName = useCallback(async (): Promise<Project | null> => {
    if (!projectId) return null;
    const found = (await listProjects()).projects.find((project) => project.id === projectId);
    return { id: projectId, name: found?.name ?? "This project", place: found?.place ?? null };
  }, [projectId]);
  const named = useLoad(fetchName, "Couldn't load this project. Check your connection.");
  const project = picked ?? (named.load.state === "ready" ? named.load.data : null);
  return (
    <View className="flex-1 bg-background" style={{ paddingBottom: insets.bottom }}>
      <Stack.Screen options={{ title: "Create" }} />
      {project ? (
        <Actions project={project} />
      ) : projectId ? (
        <View className="pt-inset">
          {named.load.state === "failed" ? (
            <View className="px-margin">
              <LoadFailed message={named.load.message} onRetry={named.load.canRetry ? () => void named.refresh("first") : undefined} />
            </View>
          ) : (
            <Skeleton label="Loading this project" />
          )}
        </View>
      ) : (
        <ProjectPicker onPick={setPicked} />
      )}
    </View>
  );
}
