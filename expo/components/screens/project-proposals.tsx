import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { deleteProposal, getProposalPdf, listProjectProposals, setProposalStatus } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { openPdf, pdfAvailable } from "@/lib/open-pdf";
import { decisionFailure } from "@/lib/order-failure";
import { formatMoney } from "@/lib/order-review";
import { type ProposalRow, takeProposalsStale } from "@/lib/proposals";
import type { Tone } from "@/lib/projects-view";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const TONE: Record<string, Tone> = { accepted: "green", sent: "amber", declined: "red" };
const mono = { fontVariant: ["tabular-nums" as const] };

/** The company's saved quotes on a project, as the website's "Quotes / proposals" card lists them, with the same actions. */
export function ProjectProposalsScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const fetcher = useCallback(() => listProjectProposals({ id: projectId }), [projectId]);
  const { load, refreshing, refresh, setData } = useLoad(fetcher, "Couldn't load the quotes. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  // A quote saved on the builder shows when the person comes back.
  useFocusEffect(
    useCallback(() => {
      if (takeProposalsStale()) void refresh("pull");
    }, [refresh]),
  );

  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ id: string; message: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const run = async (row: ProposalRow, work: () => Promise<void>, fallback: string) => {
    if (busy) return;
    setBusy(row.id);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem({ id: row.id, message: decisionFailure(error, fallback) });
    } finally {
      setBusy(null);
    }
  };
  const replace = (saved: ProposalRow) => setData((current) => ({ ...current, proposals: current.proposals.map((entry) => (entry.id === saved.id ? saved : entry)) }));

  const move = (row: ProposalRow, status: "sent" | "accepted" | "declined") =>
    run(
      row,
      async () => {
        replace(await setProposalStatus({ id: row.id, status }));
        success();
        toast.show({ message: status === "sent" ? `${row.number} marked sent` : status === "accepted" ? `${row.number} accepted` : `${row.number} declined`, symbol: "checkmark" });
      },
      "The quote wasn't updated. Check your connection and try again.",
    );
  const pdf = (row: ProposalRow) =>
    run(
      row,
      async () => {
        const file = await getProposalPdf({ id: row.id });
        await openPdf(file.fileName, file.base64);
      },
      "The PDF couldn't be opened. Check your connection and try again.",
    );
  const remove = (row: ProposalRow) =>
    run(
      row,
      async () => {
        await deleteProposal({ id: row.id });
        setData((current) => ({ ...current, proposals: current.proposals.filter((entry) => entry.id !== row.id) }));
        setDeleting(null);
        toast.show({ message: `${row.number} deleted`, symbol: "trash" });
      },
      "The quote wasn't deleted. Check your connection and try again.",
    );

  const canCreate = !!data && !data.blocked;

  return (
    <View className="flex-1 bg-background">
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
        data={data?.proposals ?? []}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (canCreate ? 0 : insets.bottom) + space.group }]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        ListHeaderComponent={
          <View className="px-margin pb-item">
            <ScreenTitle {...(data ? { eyebrow: data.project.name } : {})}>Quotes / proposals</ScreenTitle>
            <Text variant="caption">Bundle work orders into one priced quote for the company or client that pays for them.</Text>
            {load.state === "loading" ? <ListSkeleton label="Loading the quotes" /> : null}
            {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            {data?.blocked ? <Text className="pt-item">{data.blocked}</Text> : null}
            {data && data.proposals.length === 0 ? (
              <View className="gap-inline pt-group">
                <Text className="font-body-semibold">No quotes yet</Text>
                <Text className="text-muted-foreground">{canCreate ? "Start one below: pick the work orders, add the client and terms, and save." : "Quotes written for this project show up here."}</Text>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const working = busy === item.id;
          const confirming = deleting === item.id;
          return (
            <View className="mx-margin gap-stack rounded-card bg-card p-inset">
              <View className="flex-row flex-wrap items-center gap-stack">
                <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground">{item.number}</Text>
                <Pill tone={TONE[item.status] ?? "neutral"}>{item.statusLabel}</Pill>
                <Text variant="caption">{item.items === 1 ? "1 item" : `${item.items} items`}</Text>
              </View>
              <Text className="font-body-semibold">{item.title}</Text>
              <Text variant="caption">{item.schedule ? `${item.client} · ${item.schedule}` : item.client}</Text>
              <Text className="font-mono text-[22px] leading-[28px]" style={mono}>
                {formatMoney(item.total)}
              </Text>
              {problem?.id === item.id ? (
                <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                  {problem.message}
                </Text>
              ) : null}
              {working ? (
                <View accessibilityLabel="Working" className="min-h-[44px] items-center justify-center">
                  <ActivityIndicator color={colors.mutedForeground} />
                </View>
              ) : confirming ? (
                <View className="gap-stack">
                  <Text className="font-body-semibold">
                    Delete {item.number}? This removes the quote and its cover details. The work orders inside it stay untouched.
                  </Text>
                  <View className="flex-row gap-stack">
                    <Button variant="ghost" className="min-w-[96px]" onPress={() => setDeleting(null)}>
                      Cancel
                    </Button>
                    <Button variant="default" className="flex-1" accessibilityLabel={`Delete quote ${item.number}`} onPress={() => void remove(item)}>
                      Delete quote
                    </Button>
                  </View>
                </View>
              ) : (
                <View className="gap-stack">
                  <View className="flex-row gap-stack">
                    {item.next ? (
                      <Button
                        variant="accent"
                        className="flex-1"
                        accessibilityLabel={`${item.next.label}, ${item.number}`}
                        onPress={() => void move(item, item.next?.status === "accepted" ? "accepted" : "sent")}
                      >
                        {item.next.label}
                      </Button>
                    ) : null}
                    {item.status === "sent" ? (
                      <Button variant="tinted" className="flex-1" accessibilityLabel={`Declined, ${item.number}`} onPress={() => void move(item, "declined")}>
                        Declined
                      </Button>
                    ) : null}
                  </View>
                  <View className="flex-row gap-stack">
                    <Button
                      variant="tinted"
                      className="flex-1"
                      accessibilityLabel={`Edit quote ${item.number}`}
                      onPress={() => router.push({ pathname: "/proposal-edit/[projectId]", params: { projectId, proposalId: item.id } })}
                    >
                      Edit
                    </Button>
                    <Button variant="tinted" className="flex-1" accessibilityLabel={`PDF of quote ${item.number}`} onPress={() => void pdf(item)}>
                      PDF
                    </Button>
                    <Button variant="ghost" className="flex-1" accessibilityLabel={`Delete ${item.number}`} onPress={() => setDeleting(item.id)}>
                      Delete
                    </Button>
                  </View>
                  {pdfAvailable ? null : <Text variant="caption">Opening the PDF needs the latest version of the app.</Text>}
                </View>
              )}
            </View>
          );
        }}
      />
      {canCreate ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="px-margin pt-item">
            <Button variant="accent" onPress={() => router.push({ pathname: "/proposal-edit/[projectId]", params: { projectId } })}>
              New quote
            </Button>
          </View>
        </View>
      ) : null}
    </View>
  );
}
