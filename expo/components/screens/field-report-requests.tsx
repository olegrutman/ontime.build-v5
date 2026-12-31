import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, Switch, View } from "react-native";

import { Choice } from "@/components/choice";
import { ActionBar } from "@/components/order-create-parts";
import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { type ListFieldReportRequestHistoryOutput, getFieldReportRequests, listFieldReportRequestHistory, setFieldReportRequestEnabled } from "@/lib/api.gen";
import { type RequestRow, type RequestTab, startTab } from "@/lib/field-report-requests";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type HistoryRow = ListFieldReportRequestHistoryOutput["rows"][number];
type Item = { kind: "request"; row: RequestRow } | { kind: "history"; row: HistoryRow };

const sentAt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function Note({ title, children }: { title?: string; children: string }) {
  return (
    <View className="mx-margin mt-item gap-inline rounded-card bg-card p-inset">
      {title ? <Text className="font-body-semibold">{title}</Text> : null}
      <Text variant="caption" className="text-[15px] leading-[20px]">
        {children}
      </Text>
    </View>
  );
}

/** One request: who and which job, what and when, how it goes out and where it stands today. A request the company sends opens its editor and carries its on/off switch. */
function RequestCard({ row, onOpen, onToggle }: { row: RequestRow; onOpen?: (() => void) | undefined; onToggle?: ((enabled: boolean) => void) | undefined }) {
  const colors = useThemeColors();
  const body = (
    <View className="flex-1 gap-stack">
      <View>
        <Text className="font-body-semibold">{row.company}</Text>
        <Text variant="caption">{row.detail}</Text>
      </View>
      <View>
        <Text className="text-[15px] leading-[20px]">{`${row.project} · ${row.kindLabel}`}</Text>
        <Text className="font-mono text-[14px] leading-[20px] text-muted-foreground">{row.when}</Text>
      </View>
      <View className="flex-row flex-wrap gap-inline">
        {row.direction === "sent" ? row.channels.map((channel) => <Pill key={channel}>{channel}</Pill>) : null}
        {row.textsNotSetUp ? <Pill tone="amber">Texts not set up</Pill> : null}
        <Pill tone={row.status.tone === "__unknown__" ? "neutral" : row.status.tone}>{row.status.label}</Pill>
      </View>
    </View>
  );
  return (
    <View className="mx-margin mt-item flex-row items-center gap-item rounded-card bg-card p-inset">
      {onOpen ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Edit request for ${row.company} on ${row.project}`} onPress={onOpen} className="min-h-[44px] flex-1 active:opacity-70">
          {body}
        </Pressable>
      ) : (
        body
      )}
      {onToggle ? (
        <Switch
          accessibilityLabel={`${row.enabled ? "Pause" : "Turn on"} request for ${row.company} on ${row.project}`}
          value={row.enabled}
          onValueChange={onToggle}
          trackColor={{ true: colors.primary }}
        />
      ) : null}
    </View>
  );
}

/** The website's Field Report requests page: what the company asks the companies it hired, what is asked of it, and what went out. */
export function FieldReportRequestsScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const { load, refreshing, refresh, setData } = useLoad(getFieldReportRequests, "Couldn't load your requests. Check your connection.");
  const setup = load.state === "ready" ? load.data : null;
  const [picked, setPicked] = useState<RequestTab | null>(null);
  const tab: RequestTab = picked ?? (setup ? startTab(setup) : "sent");
  const [history, setHistory] = useState<{ state: "idle" | "loading" | "failed" } | { state: "ready"; rows: HistoryRow[] }>({ state: "idle" });

  const loadHistory = useCallback(async () => {
    setHistory({ state: "loading" });
    try {
      setHistory({ state: "ready", rows: (await listFieldReportRequestHistory()).rows });
    } catch {
      setHistory({ state: "failed" });
    }
  }, []);
  const pick = (next: RequestTab) => {
    setPicked(next);
    if (next === "history") void loadHistory();
  };

  const toggle = async (row: RequestRow, enabled: boolean) => {
    // Shown at once; the server's answer replaces it.
    setData((data) => ({ ...data, sent: data.sent.map((item) => (item.id === row.id ? { ...item, enabled } : item)) }));
    try {
      const saved = await setFieldReportRequestEnabled({ id: row.id, enabled });
      setData(() => saved);
      toast.show({ message: enabled ? "Request turned on" : "Request paused", symbol: "checkmark" });
    } catch (error) {
      setData((data) => ({ ...data, sent: data.sent.map((item) => (item.id === row.id ? { ...item, enabled: !enabled } : item)) }));
      toast.show({ message: decisionFailure(error, "The request wasn't changed. Check your connection and try again.") });
    }
  };
  const open = (id: string, preset?: { project: string; company: string }) => router.push({ pathname: "/field-report-request/[id]", params: { id, ...preset } });

  const items: Item[] = !setup
    ? []
    : tab === "history"
      ? history.state === "ready"
        ? history.rows.map((row) => ({ kind: "history" as const, row }))
        : []
      : setup[tab].map((row) => ({ kind: "request" as const, row }));

  const empty = !setup ? null : tab === "sent" ? (
    !setup.targets.length ? (
      <Note>You have no hired companies on active jobs yet, so there is nobody to ask. Requests other companies make of you are under “I receive”.</Note>
    ) : (
      <Note title="No requests set up yet.">No Field Report texts or emails are sent until you complete and turn on a request for the company and job.</Note>
    )
  ) : tab === "received" ? (
    <Note>No company has set up a request for you. Field Report texts and emails require a complete, enabled request from the company asking for your report.</Note>
  ) : history.state === "loading" || history.state === "idle" ? (
    <View className="px-margin">
      <ListSkeleton label="Loading history" />
    </View>
  ) : history.state === "failed" ? (
    <View className="px-margin">
      <LoadFailed message="Couldn't load the history. Check your connection." onRetry={() => void loadHistory()} />
    </View>
  ) : (
    <Note>Nothing has been sent yet. Scheduled requests appear here after their send time.</Note>
  );

  const footer =
    setup && tab === "sent" && setup.uncovered.length > 0 && setup.sent.length > 0 ? (
      <View className="mx-margin mt-group gap-stack rounded-card bg-secondary p-inset">
        <Text className="font-body-semibold">Jobs without a request</Text>
        <Text variant="caption">No Field Report texts or emails are sent without a complete, enabled request.</Text>
        {setup.uncovered.map((option) => (
          <View key={`${option.projectId}:${option.companyId}`} className="flex-row items-center gap-item">
            <Text className="flex-1 text-[15px] leading-[20px]">{`${option.project} · ${option.company}`}</Text>
            <Button variant="tinted" accessibilityLabel={`Set up a request for ${option.company} on ${option.project}`} onPress={() => open("new", { project: option.projectId, company: option.companyId })}>
              Set up
            </Button>
          </View>
        ))}
      </View>
    ) : setup && tab === "received" && setup.received.length > 0 ? (
      <Text variant="caption" className="px-margin pt-item">
        How you receive requests is your own choice in Settings. A company asking you cannot turn texts on for you.
      </Text>
    ) : undefined;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ headerShown: true, title: "", headerBackTitle: "More", headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.primary }} />
      <FlatList
        className="flex-1"
        data={items}
        keyExtractor={(item) => `${item.kind}:${item.row.id}`}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull").then(() => (tab === "history" ? loadHistory() : undefined))} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}
        ListHeaderComponent={
          <View className="px-margin">
            <Text accessibilityRole="header" className="font-heading text-[32px] uppercase leading-[34px]">
              Field Report requests
            </Text>
            <Text variant="caption" className="mt-stack text-[15px] leading-[20px]">
              You decide what you ask the companies you hired, when, and on which job. Each company sets up its own requests.
            </Text>
            {load.state === "loading" ? <ListSkeleton label="Loading your requests" /> : null}
            {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            {setup ? (
              <View accessibilityRole="radiogroup" accessibilityLabel="Which requests" className="mt-item flex-row gap-stack">
                <Choice label={`I send · ${setup.sent.length}`} selected={tab === "sent"} onPress={() => pick("sent")} />
                <Choice label={`I receive · ${setup.received.length}`} selected={tab === "received"} onPress={() => pick("received")} />
                <Choice label="History" selected={tab === "history"} onPress={() => pick("history")} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={empty ?? undefined}
        ListFooterComponent={footer}
        renderItem={({ item }) =>
          item.kind === "request" ? (
            <RequestCard
              row={item.row}
              onOpen={item.row.direction === "sent" ? () => open(item.row.id) : () => router.push({ pathname: "/field-reports/[projectId]", params: { projectId: item.row.projectId } })}
              onToggle={item.row.direction === "sent" ? (enabled) => void toggle(item.row, enabled) : undefined}
            />
          ) : (
            <View className="mx-margin mt-item gap-inline rounded-card bg-card p-inset">
              <Text className="font-body-semibold">{`${item.row.company} · ${item.row.project}`}</Text>
              <Text className="text-[15px] leading-[20px]">{item.row.text}</Text>
              <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground">{sentAt.format(new Date(item.row.sentAt))}</Text>
            </View>
          )
        }
      />
      {setup && tab === "sent" && setup.targets.length > 0 ? (
        <ActionBar>
          <Button variant="accent" className="flex-1" onPress={() => open("new")}>
            New request
          </Button>
        </ActionBar>
      ) : null}
    </View>
  );
}
