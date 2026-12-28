import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getPurchaseOrder, savePurchaseOrderPricing } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { formatMoney } from "@/lib/order-review";
import { typedNumber } from "@/lib/order-pricing";
import { keepPurchaseOrder, type PriceEntry, pricingRequest, pricingTotals, recallPurchaseOrder, startingPrices } from "@/lib/purchase-orders";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const mono = { fontVariant: ["tabular-nums" as const] };

/** The supplier's pricing for a purchase order: a unit price and lead time per line, sales tax, then save as a draft or share with the buyer. */
export function PurchaseOrderPricingScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const fetcher = useCallback(() => getPurchaseOrder({ id }), [id]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load this purchase order. Check your connection.", "This purchase order isn't available to your account.");
  // Until the fresh copy arrives, the form works from the purchase order the person just had on screen.
  const order = load.state === "ready" ? load.data : recallPurchaseOrder(id);
  const [typed, setTyped] = useState<Record<string, PriceEntry> | null>(null);
  const [tax, setTax] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // The fields start from the saved prices once, and keep what the person types after that.
  useEffect(() => {
    if (order && typed == null) {
      setTyped(startingPrices(order.lines));
      setTax(order.pricing?.taxPercent ? String(order.pricing.taxPercent) : "");
    }
  }, [order, typed]);

  const entries = typed ?? {};
  const taxText = tax ?? "";
  const totals = order ? pricingTotals(order.lines, entries, taxText) : null;
  const set = (lineId: string, change: Partial<PriceEntry>) => {
    setProblem(null);
    setSharing(false);
    setTyped((current) => {
      const before = current?.[lineId] ?? { price: "", lead: "" };
      return { ...(current ?? {}), [lineId]: { ...before, ...change } };
    });
  };

  const save = async (share: boolean) => {
    if (!order || saving) return;
    const request = pricingRequest(order.lines, entries, taxText, share);
    if (typeof request === "string") {
      setSharing(false);
      return setProblem(request);
    }
    if (share && !sharing) return setSharing(true);
    setSaving(true);
    setProblem(null);
    try {
      const saved = await savePurchaseOrderPricing({ id, ...request, share });
      keepPurchaseOrder(saved);
      success();
      toast.show({ message: share ? "Pricing shared with the buyer" : "Draft pricing saved", symbol: "checkmark" });
      router.back();
    } catch (error) {
      setProblem(decisionFailure(error, "It didn't save. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };

  const open = !!order?.pricing;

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
        data={open && order ? order.lines : []}
        keyExtractor={(line) => line.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        ListHeaderComponent={
          <View className="pb-item">
            {load.state === "loading" && !order ? <ListSkeleton label="Loading this purchase order" /> : null}
            {load.state === "failed" && !order ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            {order ? (
              <View>
                <Text variant="caption" className="font-mono" style={mono}>
                  {order.number}
                </Text>
                <Text accessibilityRole="header" className="mt-inline font-heading-heavy text-[34px] uppercase leading-[42px]">
                  Pricing
                </Text>
                <Text className="text-muted-foreground">
                  {open
                    ? "Enter your unit price for each line. Save draft keeps the prices to yourself; Save pricing shares them with the buyer."
                    : "This purchase order isn't open for your pricing right now."}
                </Text>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item: line }) => {
          const entry = entries[line.id] ?? { price: "", lead: "" };
          const lineTotal = (typedNumber(entry.price) ?? 0) * line.quantity;
          return (
            <View className="gap-stack rounded-card bg-card p-inset">
              <View className="flex-row gap-item">
                <Text className="flex-1 font-body-semibold">
                  {line.number}. {line.description}
                </Text>
                <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
                  {line.quantity.toLocaleString("en-US")} {line.unit}
                </Text>
              </View>
              {line.sku || line.detail ? <Text variant="caption">{[line.sku, line.detail].filter(Boolean).join(" · ")}</Text> : null}
              <View className="flex-row gap-item">
                <View className="flex-1 gap-inline">
                  <Text variant="caption" className="font-body-semibold">
                    Unit price
                  </Text>
                  <Input
                    accessibilityLabel={`Unit price, line ${line.number}`}
                    placeholder="$0.00"
                    keyboardType="decimal-pad"
                    value={entry.price}
                    onChangeText={(price) => set(line.id, { price })}
                    editable={!saving}
                  />
                </View>
                <View className="w-[112px] gap-inline">
                  <Text variant="caption" className="font-body-semibold">
                    Lead time, days
                  </Text>
                  <Input
                    accessibilityLabel={`Lead time in days, line ${line.number}`}
                    placeholder="Days"
                    keyboardType="number-pad"
                    value={entry.lead}
                    onChangeText={(lead) => set(line.id, { lead })}
                    editable={!saving}
                  />
                </View>
              </View>
              <Text className="font-mono text-[15px] leading-[20px] text-muted-foreground" style={mono}>
                Line total {formatMoney(lineTotal)}
              </Text>
            </View>
          );
        }}
        ListFooterComponent={
          open && totals ? (
            <View className="gap-item pt-group">
              <View className="gap-inline">
                <Text variant="caption" className="font-body-semibold">
                  Sales tax, %
                </Text>
                <Input
                  accessibilityLabel="Sales tax percent"
                  placeholder="0"
                  keyboardType="decimal-pad"
                  value={taxText}
                  onChangeText={(next) => {
                    setProblem(null);
                    setSharing(false);
                    setTax(next);
                  }}
                  editable={!saving}
                />
              </View>
              <View className="gap-inline">
                <View className="flex-row">
                  <Text className="flex-1 text-muted-foreground">Subtotal</Text>
                  <Text className="font-mono" style={mono}>
                    {formatMoney(totals.subtotal)}
                  </Text>
                </View>
                <View className="flex-row">
                  <Text className="flex-1 text-muted-foreground">Sales tax</Text>
                  <Text className="font-mono" style={mono}>
                    {formatMoney(totals.tax)}
                  </Text>
                </View>
                <View className="flex-row items-baseline">
                  <Text className="flex-1 font-body-semibold">Grand total</Text>
                  <Text className="font-mono text-[28px] leading-[34px]" style={mono} numberOfLines={1} adjustsFontSizeToFit>
                    {formatMoney(totals.total)}
                  </Text>
                </View>
              </View>
            </View>
          ) : undefined
        }
      />
      {open && totals ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="gap-item px-margin pt-item">
            {sharing ? (
              <View className="gap-inline">
                <Text className="font-body-semibold">Save pricing and share with the buyer?</Text>
                <Text className="text-[15px] leading-[20px] text-muted-foreground">
                  Your pricing of {formatMoney(totals.total)} will be shared with the buyer. You can then mark the order as Ordered. Prices stay locked unless the buyer returns the order to you.
                </Text>
              </View>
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
            ) : sharing ? (
              <View className="flex-row items-center gap-stack">
                <Button variant="ghost" className="min-w-[96px]" onPress={() => setSharing(false)}>
                  Keep editing
                </Button>
                <Button variant="accent" className="flex-1" onPress={() => void save(true)}>
                  Share pricing
                </Button>
              </View>
            ) : (
              <View className="flex-row items-center gap-stack">
                <Button variant="tinted" className="flex-1" onPress={() => void save(false)}>
                  Save draft
                </Button>
                <Button variant="accent" className="flex-1" onPress={() => void save(true)}>
                  Save pricing
                </Button>
              </View>
            )}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
