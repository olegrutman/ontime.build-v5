import { Stack, useFocusEffect, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Pill } from "@/components/pill";
import { PoMeter } from "@/components/po-meter";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { actOnPurchaseOrder, getPurchaseOrder, getPurchaseOrderPdf } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { invoicesVersion } from "@/lib/invoice-create";
import { readable } from "@/lib/layout";
import { openPdf, pdfAvailable } from "@/lib/open-pdf";
import { decisionFailure } from "@/lib/order-failure";
import { formatMoney } from "@/lib/order-review";
import { typedDay } from "@/lib/order-pricing";
import { deliveryDay, type PurchaseOrder, type PurchaseOrderAction, rememberPurchaseOrder, shortDay, statusTone, takePurchaseOrder } from "@/lib/purchase-orders";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };
type Line = PurchaseOrder["lines"][number];
type ActionKey = Parameters<typeof actOnPurchaseOrder>[0]["action"];
const KNOWN: readonly string[] = ["submit", "approve", "return", "remind", "ordered", "schedule", "delivered", "delete"] satisfies ActionKey[];

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-w-[45%] flex-1">
      <Text variant="caption">{label}</Text>
      <Text className="font-body-semibold" numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

/** One line as the website's table row: what it is, how many, and its price when this company may see it. */
function LineRow({ line }: { line: Line }) {
  return (
    <View className="gap-inline px-margin py-item">
      <View className="flex-row gap-item">
        <View className="flex-1">
          <Text className="font-body-semibold">{line.description}</Text>
          {line.sku ? (
            <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
              {line.sku}
            </Text>
          ) : null}
        </View>
        <View className="items-end">
          <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
            {line.quantity.toLocaleString("en-US")} {line.unit}
          </Text>
          {line.total != null ? (
            <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
              {formatMoney(line.total)}
            </Text>
          ) : null}
        </View>
      </View>
      {line.unitPrice != null ? <Text variant="caption">{formatMoney(line.unitPrice)} each</Text> : null}
      {line.detail ? <Text variant="caption">{line.detail}</Text> : null}
      {line.note ? <Text variant="caption">{line.note}</Text> : null}
      {line.supplierNote ? <Text variant="caption">Supplier: {line.supplierNote}</Text> : null}
      {line.leadDays ? <Text variant="caption">{line.leadDays} day lead time</Text> : null}
      {line.unavailable || line.change ? (
        <View className="flex-row flex-wrap gap-inline pt-inline">
          {line.unavailable ? <Pill tone="red">Out of stock / unavailable</Pill> : null}
          {line.change === "edited" ? <Pill tone="amber">Edited from estimate</Pill> : null}
          {line.change === "added" ? <Pill tone="green">Added to PO</Pill> : null}
        </View>
      ) : null}
    </View>
  );
}

/** One purchase order as on the website: where it stands, what is on it, and the steps this company may take. */
export function PurchaseOrderScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const fetcher = useCallback(() => getPurchaseOrder({ id }), [id]);
  const { load, refreshing, refresh, setData } = useLoad(fetcher, "Couldn't load this purchase order. Check your connection.", "This purchase order isn't available to your account.");
  const order = load.state === "ready" ? load.data : null;
  const [asking, setAsking] = useState<PurchaseOrderAction | null>(null);
  const [typed, setTyped] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (order) rememberPurchaseOrder(order);
  }, [order]);
  // Prices saved on the pricing screen show the moment the person comes back.
  useFocusEffect(
    useCallback(() => {
      const changed = takePurchaseOrder(id);
      if (changed) setData(() => changed);
    }, [id, setData]),
  );
  useEffect(() => setProblem(null), [typed]);
  // An invoice made from this order takes its invoice button away when the person comes back.
  const invoicesSeen = useRef(invoicesVersion());
  useFocusEffect(
    useCallback(() => {
      if (invoicesSeen.current !== invoicesVersion()) {
        invoicesSeen.current = invoicesVersion();
        void refresh("pull");
      }
    }, [refresh]),
  );
  const [opening, setOpening] = useState(false);
  const [pdfProblem, setPdfProblem] = useState<string | null>(null);
  const openCopy = async () => {
    if (opening) return;
    setOpening(true);
    setPdfProblem(null);
    try {
      const file = await getPurchaseOrderPdf({ id });
      await openPdf(file.fileName, file.base64);
    } catch (error) {
      setPdfProblem(decisionFailure(error, "The PDF couldn't be opened. Check your connection and try again."));
    } finally {
      setOpening(false);
    }
  };

  const run = async (action: PurchaseOrderAction, extra: { email?: string; date?: string } = {}) => {
    if (saving || !KNOWN.includes(action.key)) return;
    setSaving(true);
    setProblem(null);
    try {
      const result = await actOnPurchaseOrder({ id, action: action.key as ActionKey, ...extra });
      success();
      toast.show({ message: result.message, symbol: action.key === "delete" ? "trash" : "checkmark" });
      setAsking(null);
      setTyped("");
      if (result.order) {
        const next = result.order;
        setData(() => next);
      } else router.back();
    } catch (error) {
      setProblem(decisionFailure(error, "It didn't save. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  const start = (action: PurchaseOrderAction) => {
    setProblem(null);
    if (action.blocked) return setProblem(action.blocked);
    if (action.key === "pricing") return router.push({ pathname: "/purchase-order-pricing/[id]", params: { id } });
    if (!KNOWN.includes(action.key)) return void (order ? WebBrowser.openBrowserAsync(order.url) : undefined);
    if (action.confirm || action.needs) {
      setTyped(action.needs === "date" && order?.scheduledFor ? typedDay(order.scheduledFor) : "");
      return setAsking(action);
    }
    void run(action);
  };

  const confirm = () => {
    if (!asking) return;
    if (asking.needs === "email") {
      const email = typed.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setProblem("Enter the supplier's email address.");
      return void run(asking, { email });
    }
    if (asking.needs === "date") {
      const date = deliveryDay(typed);
      if (!date) return setProblem("Enter the delivery day as month/day/year, today or later.");
      return void run(asking, { date });
    }
    void run(asking);
  };

  const [main, ...rest] = order?.actions ?? [];
  const hasBar = !!order && (order.actions.length > 0 || !!order.waiting);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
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
        data={order?.lines ?? []}
        keyExtractor={(line) => line.id}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (hasBar ? 0 : insets.bottom) + space.group }]}
        ItemSeparatorComponent={() => <View className="ml-margin h-hairline bg-border" />}
        ListHeaderComponent={
          <View>
            <View className="px-margin">
              {load.state === "loading" ? <ListSkeleton label="Loading this purchase order" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            </View>
            {order ? (
              <View className="gap-item px-margin">
                <View>
                  {order.projectName ? (
                    <Text variant="caption" className="font-body-medium">
                      {order.projectName}
                    </Text>
                  ) : null}
                  <Text accessibilityRole="header" className="mt-inline font-mono text-[22px] leading-[28px]" style={mono}>
                    {order.number}
                  </Text>
                  <Text className="text-muted-foreground">{order.name}</Text>
                </View>
                <View className="flex-row flex-wrap gap-inline">
                  <Pill tone={statusTone(order.status)}>{order.status}</Pill>
                  {order.supplierRaised ? <Pill>Supplier raised</Pill> : null}
                </View>
                <PoMeter stages={order.stages} caption={order.lifecycle} dated />
                <View className="flex-row flex-wrap gap-item rounded-card bg-card p-inset">
                  <Fact label="Supplier" value={order.supplier ?? "—"} />
                  <Fact label="Created" value={shortDay(order.createdAt, true)} />
                  {order.scheduledFor ? <Fact label="Scheduled delivery" value={shortDay(order.scheduledFor, true)} /> : null}
                  {order.deliveredAt ? <Fact label="Delivered" value={shortDay(order.deliveredAt, true)} /> : null}
                </View>
                {order.priceHidden ? <Text className="text-muted-foreground">Pricing is managed by another company and isn't shown to you.</Text> : null}
                <Text variant="caption" className="pt-item font-body-semibold">
                  {`Line items · ${order.lines.length}`}
                </Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={order ? <Text className="px-margin py-item text-muted-foreground">This purchase order has no items yet.</Text> : undefined}
        renderItem={({ item }) => <LineRow line={item} />}
        ListFooterComponent={
          order ? (
            <View className="gap-item px-margin pt-item">
              {order.removed.length > 0 ? (
                <View className="gap-inline">
                  <Text variant="caption" className="font-body-semibold">
                    Removed from the estimate
                  </Text>
                  {order.removed.map((item) => (
                    <Text key={item.id} className="text-muted-foreground" style={{ textDecorationLine: "line-through" }}>
                      {item.quantity.toLocaleString("en-US")} {item.unit} · {item.description}
                    </Text>
                  ))}
                </View>
              ) : null}
              {order.totals ? (
                <View className="gap-inline rounded-card bg-card p-inset">
                  {order.totals.taxPercent > 0 ? (
                    <>
                      <View className="flex-row">
                        <Text className="flex-1 text-muted-foreground">Subtotal</Text>
                        <Text className="font-mono" style={mono}>
                          {formatMoney(order.totals.subtotal)}
                        </Text>
                      </View>
                      <View className="flex-row">
                        <Text className="flex-1 text-muted-foreground">Sales tax ({order.totals.taxPercent}%)</Text>
                        <Text className="font-mono" style={mono}>
                          {formatMoney(order.totals.tax)}
                        </Text>
                      </View>
                    </>
                  ) : null}
                  <View className="flex-row items-baseline">
                    <Text className="flex-1 font-body-semibold">{order.totals.taxPercent > 0 ? "Grand total" : "Total"}</Text>
                    <Text className="font-mono text-[22px] leading-[28px]" style={mono}>
                      {formatMoney(order.totals.total)}
                    </Text>
                  </View>
                </View>
              ) : null}
              {order.notes ? (
                <View className="gap-inline">
                  <Text variant="caption" className="font-body-semibold">
                    Notes
                  </Text>
                  <Text>{order.notes}</Text>
                </View>
              ) : null}
              <View className="gap-stack pt-item">
                <Text variant="caption" className="font-body-semibold">
                  Activity
                </Text>
                {order.timeline.map((step) => (
                  <View key={step.label} className="flex-row items-center gap-item">
                    <View className={cn("h-[10px] w-[10px] rounded-full", step.at ? "bg-emerald-600 dark:bg-emerald-400" : "bg-muted")} />
                    <Text className={cn("flex-1", step.at ? "text-foreground" : "text-muted-foreground")}>{step.label}</Text>
                    <Text variant="caption">{step.at ? shortDay(step.at, true) : "Pending"}</Text>
                  </View>
                ))}
              </View>
              {order.extras ? (
                <View className="gap-stack pt-item">
                  <Text variant="caption" className="font-body-semibold">
                    Documents
                  </Text>
                  {order.extras.invoice ? (
                    <Button variant="tinted" onPress={() => router.push({ pathname: "/purchase-order-invoice/[id]", params: { id } })}>
                      {order.extras.invoice.label}
                    </Button>
                  ) : null}
                  <View className="flex-row gap-stack">
                    {opening ? (
                      <View accessibilityLabel="Making the PDF" className="min-h-[44px] flex-1 items-center justify-center">
                        <ActivityIndicator color={colors.mutedForeground} />
                      </View>
                    ) : (
                      <Button variant="tinted" className="flex-1" disabled={!pdfAvailable} onPress={() => void openCopy()}>
                        PDF copy
                      </Button>
                    )}
                    <Button variant="tinted" className="flex-1" onPress={() => router.push({ pathname: "/purchase-order-email/[id]", params: { id } })}>
                      Email PO
                    </Button>
                  </View>
                  {pdfAvailable ? null : <Text variant="caption">Opening the PDF needs the latest version of the app.</Text>}
                  {pdfProblem ? (
                    <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                      {pdfProblem}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              {order.canEdit ? (
                <Button variant="tinted" onPress={() => router.push({ pathname: "/purchase-order-edit/[id]", params: { id } })}>
                  Edit items and delivery
                </Button>
              ) : null}
              <Button variant="ghost" onPress={() => void WebBrowser.openBrowserAsync(order.url)}>
                Open on the website
              </Button>
            </View>
          ) : undefined
        }
      />
      {hasBar && order ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="gap-item px-margin pt-item">
            {asking ? (
              <View className="gap-stack">
                <Text className="font-body-semibold">{asking.confirm?.title ?? asking.label}</Text>
                {asking.confirm ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{asking.confirm.body}</Text> : null}
                {asking.needs === "email" ? (
                  <Input
                    accessibilityLabel="Supplier's email address"
                    placeholder="Supplier's email address"
                    value={typed}
                    onChangeText={setTyped}
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!saving}
                  />
                ) : null}
                {asking.needs === "date" ? (
                  <Input
                    accessibilityLabel="Delivery day, month/day/year"
                    placeholder="Delivery day, such as 6/18/2027"
                    value={typed}
                    onChangeText={setTyped}
                    keyboardType="numbers-and-punctuation"
                    editable={!saving}
                  />
                ) : null}
              </View>
            ) : order.waiting ? (
              <Text className="text-muted-foreground">{order.waiting}</Text>
            ) : null}
            {problem ? (
              <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                {problem}
              </Text>
            ) : null}
            {saving ? (
              <View accessibilityLabel="Saving" className="min-h-[44px] items-center justify-center">
                <ActivityIndicator color={colors.mutedForeground} />
              </View>
            ) : asking ? (
              <View className="flex-row items-center gap-stack">
                <Button
                  variant="ghost"
                  className="min-w-[96px]"
                  onPress={() => {
                    setAsking(null);
                    setTyped("");
                    setProblem(null);
                  }}
                >
                  Cancel
                </Button>
                <Button variant={asking.style === "destructive" ? "default" : "accent"} className="flex-1" onPress={confirm}>
                  {asking.confirm?.label ?? (asking.needs === "date" ? "Save delivery day" : asking.label)}
                </Button>
              </View>
            ) : main ? (
              <View className="gap-stack">
                <Button variant="accent" onPress={() => start(main)}>
                  {main.label}
                </Button>
                {rest.length > 0 ? (
                  <View className="flex-row flex-wrap gap-stack">
                    {rest.map((action) => (
                      <Button key={action.key} variant={action.style === "destructive" ? "ghost" : "tinted"} className="min-w-[45%] flex-1" onPress={() => start(action)}>
                        {action.label}
                      </Button>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
