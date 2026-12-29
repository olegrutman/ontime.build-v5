import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef } from "react";
import { RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListRow, ListSkeleton, LoadFailed, RowSeparator, ScreenTitle, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { listInvoices } from "@/lib/api.gen";
import { invoicesVersion } from "@/lib/invoice-create";
import { invoiceSections, invoiceStatus } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { formatMoney } from "@/lib/order-review";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

/** A project's invoices that the person's company sent or received, with their own next steps first. */
export function ProjectInvoicesScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const fetcher = useCallback(() => listInvoices({ projectId }), [projectId]);
  const { load, refreshing, refresh } = useLoad(
    fetcher,
    "Couldn't load the invoices. Check your connection.",
    "This project isn't available to your account.",
  );
  const sections = load.state === "ready" ? invoiceSections(load.data.invoices) : [];
  const newInvoice = load.state === "ready" ? (load.data.newInvoice ?? null) : null;
  // On a fixed-price project invoices start from the Schedule of Values.
  const scheduleInvoice = load.state === "ready" && !newInvoice ? (load.data.newScheduleInvoice ?? null) : null;
  // An invoice made, sent or removed on another screen shows when the person comes back.
  const seen = useRef(invoicesVersion());
  useFocusEffect(
    useCallback(() => {
      if (seen.current !== invoicesVersion()) {
        seen.current = invoicesVersion();
        void refresh("pull");
      }
    }, [refresh]),
  );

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
      <SectionList
        className="flex-1 bg-background"
        sections={sections}
        keyExtractor={(invoice) => invoice.id}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (newInvoice || scheduleInvoice ? 0 : insets.bottom) + space.group }]}
        ListHeaderComponent={
          <View className="px-margin">
            <ScreenTitle>Invoices</ScreenTitle>
            {load.state === "loading" ? <ListSkeleton label="Loading the invoices" /> : null}
            {load.state === "failed" ? (
              <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
            ) : null}
            {load.state === "ready" && sections.length === 0 ? (
              <Text className="mt-group text-muted-foreground">
                Invoices your company sends or receives on this project will show here.
              </Text>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => <SectionTitle>{section.title}</SectionTitle>}
        ItemSeparatorComponent={RowSeparator}
        renderItem={({ item }) => {
          const detail = [item.sentByMe ? (item.otherCompany ? `To ${item.otherCompany}` : null) : item.otherCompany ? `From ${item.otherCompany}` : null, item.todo ?? invoiceStatus(item.status, item.paymentSent)]
            .filter(Boolean)
            .join(" · ");
          const amount = formatMoney(item.total);
          return (
            <ListRow
              title={`Invoice ${item.number}`}
              detail={detail}
              opens="screen"
              label={[`Invoice ${item.number}`, detail, amount].join(", ")}
              onPress={() => router.push({ pathname: "/invoice/[id]", params: { id: item.id } })}
              trailing={
                <Text className="font-mono text-[15px] leading-[20px]" style={{ fontVariant: ["tabular-nums"] }}>
                  {amount}
                </Text>
              }
            />
          );
        }}
      />
      {newInvoice ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="px-margin pt-item">
            <Button variant="accent" onPress={() => router.push({ pathname: "/invoice-new/[projectId]", params: { projectId } })}>
              {newInvoice.label}
            </Button>
          </View>
        </View>
      ) : null}
      {scheduleInvoice ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="gap-stack px-margin pt-item">
            {scheduleInvoice.blocker ? (
              <Text variant="caption">{scheduleInvoice.blocker}</Text>
            ) : (
              <Button variant="accent" onPress={() => router.push({ pathname: "/schedule-invoice/[projectId]", params: { projectId } })}>
                {scheduleInvoice.label}
              </Button>
            )}
          </View>
        </View>
      ) : null}
    </>
  );
}
