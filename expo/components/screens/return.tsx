import { Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Choice } from "@/components/choice";
import { DateField } from "@/components/native/DateField";
import { ActionBar } from "@/components/order-create-parts";
import { Pill } from "@/components/pill";
import { ListRow, ListSkeleton, LoadFailed, RowSeparator, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { deleteReturn, getReturn, priceReturn, returnAction, type ReturnActionInput, reviewReturn } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { dayLabel, localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { dayDate, isoDay } from "@/lib/reports";
import {
  noRestocking,
  pricingInput,
  pricingLineTotal,
  pricingProblem,
  pricingStart,
  pricingTotals,
  type Restocking,
  type ReturnDetail,
  returnTone,
  reviewInput,
  reviewLineCredit,
  type ReviewPick,
  reviewProblem,
  reviewStart,
  reviewTotals,
} from "@/lib/returns";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const mono = { fontVariant: ["tabular-nums" as const] };
type Item = ReturnDetail["items"][number];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View className="flex-1 gap-inline">
      <Text variant="caption" className="font-body-semibold">
        {label}
      </Text>
      {children}
    </View>
  );
}

function MoneyRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="min-h-[32px] flex-row items-center gap-item">
      <Text className={strong ? "flex-1 font-body-semibold" : "flex-1 text-muted-foreground"}>{label}</Text>
      <Text className={strong ? "font-mono font-body-semibold" : "font-mono"} style={mono}>
        {value}
      </Text>
    </View>
  );
}

/** The restocking fee a supplier keeps: none, a percent of the credit, or a flat amount. */
function RestockingFields({ value, onChange }: { value: Restocking; onChange: (next: Restocking) => void }) {
  return (
    <View className="gap-stack">
      <Text variant="caption" className="font-body-semibold">
        Restocking fee
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Restocking fee type" className="flex-row gap-stack">
        <Choice label="None" selected={value.type === "None"} onPress={() => onChange({ type: "None", value: "" })} />
        <Choice label="Percent" selected={value.type === "Percent"} onPress={() => onChange({ ...value, type: "Percent" })} />
        <Choice label="Flat amount" selected={value.type === "Flat"} onPress={() => onChange({ ...value, type: "Flat" })} />
      </View>
      {value.type !== "None" ? (
        <Field label={value.type === "Percent" ? "Percentage" : "Amount ($)"}>
          <Input
            className="bg-card"
            keyboardType="decimal-pad"
            value={value.value}
            onChangeText={(text) => onChange({ ...value, value: text })}
            accessibilityLabel={value.type === "Percent" ? "Restocking percentage" : "Restocking amount"}
          />
        </Field>
      ) : null}
    </View>
  );
}

/** One return as on the website: reason, logistics, each item, the credit, and the step this company takes next. */
export function ReturnScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const fetcher = useCallback(() => getReturn({ id }), [id]);
  const { load, refreshing, refresh, setData } = useLoad(fetcher, "Couldn't load this return. Check your connection.", "This return isn't available to your account.");
  const ret: ReturnDetail | null = load.state === "ready" ? load.data : null;

  const [edits, setEdits] = useState<Record<string, ReviewPick>>({});
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({});
  const [restocking, setRestocking] = useState<Restocking>(noRestocking);
  const [pickup, setPickup] = useState<string | null>(null);
  const [asking, setAsking] = useState<"delete" | "reject" | null>(null);
  const [reminded, setReminded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const review = ret?.review ?? null;
  const pricing = ret?.pricing ?? null;
  const picks = { ...reviewStart(review ?? []), ...edits };
  const prices = { ...pricingStart(pricing ?? []), ...priceEdits };
  const pickupDay = pickup ?? ret?.pickupDate ?? localDay();
  const actions = ret?.actions;
  const hasActions = !!actions && Object.values(actions).some(Boolean);

  const run = async (action: () => Promise<ReturnDetail>, message: string, failed: string) => {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const saved = await action();
      setData(() => saved);
      setAsking(null);
      setEdits({});
      setPriceEdits({});
      setRestocking(noRestocking());
      success();
      toast.show({ message, symbol: "checkmark" });
    } catch (error) {
      setProblem(decisionFailure(error, failed));
    } finally {
      setSaving(false);
    }
  };
  const step = (action: ReturnActionInput["action"], message: string, extra: Partial<ReturnActionInput> = {}) =>
    void run(() => returnAction({ id, action, ...extra }), message, "The return wasn't updated. Check your connection and try again.");
  const remind = async () => {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      await returnAction({ id, action: "remind" });
      setReminded(true);
      toast.show({ message: "Reminder sent", symbol: "checkmark" });
    } catch (error) {
      setProblem(decisionFailure(error, "The reminder wasn't sent. Check your connection and try again."));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      await deleteReturn({ id });
      toast.show({ message: "Return deleted", symbol: "checkmark" });
      router.back();
    } catch (error) {
      setProblem(decisionFailure(error, "The return wasn't deleted. Check your connection and try again."));
      setSaving(false);
    }
  };
  const approve = () => {
    if (!review) return;
    const wrong = reviewProblem(review, picks, restocking);
    if (wrong) return setProblem(wrong);
    void run(() => reviewReturn(reviewInput(id, review, picks, restocking)), "Review complete — return approved", "The review wasn't saved. Check your connection and try again.");
  };
  const price = () => {
    if (!pricing) return;
    const wrong = pricingProblem(pricing, prices, restocking);
    if (wrong) return setProblem(wrong);
    void run(() => priceReturn(pricingInput(id, pricing, prices, restocking)), "Return priced", "The pricing wasn't saved. Check your connection and try again.");
  };
  const editPick = (itemId: string, change: Partial<ReviewPick>) => {
    setProblem(null);
    setEdits((current) => ({ ...current, [itemId]: { ...(picks[itemId] ?? { flag: "Pending", reason: "", acceptedQty: "", unitCredit: "" }), ...change } }));
  };

  const renderItem = ({ item }: { item: Item }) => {
    const line = review?.find((entry) => entry.id === item.id);
    const pick = picks[item.id];
    const priced = pricing?.find((entry) => entry.id === item.id);
    return (
      <View className="mx-margin gap-stack rounded-card bg-card p-inset">
        <Text className="font-body-semibold">{item.description}</Text>
        <View className="flex-row flex-wrap items-center gap-inline">
          <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
            {item.qtyOf != null ? `${item.qty} / ${item.qtyOf} ${item.uom}` : `${item.qty} ${item.uom}`}
          </Text>
          <Pill tone={returnTone(item.returnableTone)}>{item.returnable === "Yes" ? "Returnable" : item.returnable === "No" ? "Not returnable" : "Pending"}</Pill>
        </View>
        <Text variant="caption">{[item.reason ? `Reason: ${item.reason}` : null, `Condition: ${item.condition}`, item.conditionNotes].filter(Boolean).join(" · ")}</Text>
        {item.nonreturnableReason ? <Text variant="caption">{item.nonreturnableReason}</Text> : null}
        {item.originalPrice || item.unitCredit || item.lineTotal ? (
          <View>
            {item.originalPrice ? <MoneyRow label="Original price" value={item.originalPrice} /> : null}
            {item.unitCredit ? <MoneyRow label="Unit credit" value={item.unitCredit} /> : null}
            {item.lineTotal ? <MoneyRow label="Line total" value={item.lineTotal} strong /> : null}
          </View>
        ) : null}
        {line && pick ? (
          <View className="gap-stack border-t border-border pt-item">
            <Text variant="caption" className="font-body-semibold">
              Returnable?
            </Text>
            <View accessibilityRole="radiogroup" accessibilityLabel={`Is ${item.description} returnable`} className="flex-row gap-stack">
              <Choice label="Yes" selected={pick.flag === "Yes"} onPress={() => editPick(item.id, { flag: "Yes" })} />
              <Choice label="No" selected={pick.flag === "No"} onPress={() => editPick(item.id, { flag: "No" })} />
            </View>
            {pick.flag === "Yes" ? (
              <>
                <View className="flex-row gap-stack">
                  <Field label={`Accepted qty (max ${line.requested})`}>
                    <Input className="bg-background" keyboardType="decimal-pad" value={pick.acceptedQty} onChangeText={(acceptedQty) => editPick(item.id, { acceptedQty })} accessibilityLabel={`Accepted quantity for ${item.description}`} />
                  </Field>
                  <Field label="Unit credit ($)">
                    <Input className="bg-background" keyboardType="decimal-pad" value={pick.unitCredit} onChangeText={(unitCredit) => editPick(item.id, { unitCredit })} accessibilityLabel={`Unit credit for ${item.description}`} />
                  </Field>
                </View>
                <MoneyRow label="Line credit" value={reviewLineCredit(pick)} />
              </>
            ) : null}
            {pick.flag === "No" ? (
              <Field label="Why is it not returnable?">
                <Input
                  className="min-h-[88px] bg-background"
                  multiline
                  textAlignVertical="top"
                  maxLength={1000}
                  value={pick.reason}
                  onChangeText={(reason) => editPick(item.id, { reason })}
                  accessibilityLabel={`Why ${item.description} is not returnable`}
                />
              </Field>
            ) : null}
          </View>
        ) : null}
        {priced ? (
          <View className="gap-stack border-t border-border pt-item">
            <Field label={`Unit price ($) × ${priced.qty}`}>
              <Input
                className="bg-background"
                keyboardType="decimal-pad"
                value={prices[item.id] ?? ""}
                onChangeText={(text) => {
                  setProblem(null);
                  setPriceEdits((current) => ({ ...current, [item.id]: text }));
                }}
                accessibilityLabel={`Unit price for ${item.description}`}
              />
            </Field>
            <MoneyRow label="Line total" value={pricingLineTotal(priced, prices[item.id])} />
          </View>
        ) : null}
      </View>
    );
  };

  const formTotals = review ? reviewTotals(review, picks, restocking) : pricing && pricing.length > 0 ? pricingTotals(pricing, prices, restocking) : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "Returns",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
        }}
      />
      <FlatList
        className="flex-1 bg-background"
        data={ret?.items ?? []}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (hasActions ? 0 : insets.bottom) + space.group }]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        renderItem={renderItem}
        ListHeaderComponent={
          <View>
            <View className="px-margin">
              {load.state === "loading" ? <ListSkeleton label="Loading this return" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
              {ret ? (
                <View>
                  <Text variant="caption" className="font-body-medium">
                    {ret.projectName}
                  </Text>
                  <View className="mt-stack flex-row flex-wrap items-center gap-inline">
                    <Pill tone={returnTone(ret.tone)}>{ret.statusLabel}</Pill>
                    {ret.urgency ? <Pill tone={ret.urgency === "Emergency" ? "red" : ret.urgency === "Urgent" ? "amber" : "neutral"}>{ret.urgency}</Pill> : null}
                  </View>
                  <Text accessibilityRole="header" className="mt-stack font-heading-heavy text-[30px] leading-[36px]">
                    {ret.number}
                  </Text>
                  <Text className="text-muted-foreground">{ret.headerLine}</Text>
                </View>
              ) : null}
            </View>
            {ret ? (
              <View className="pt-item">
                {[
                  { label: "Supplier", value: ret.supplierName ?? "—" },
                  { label: "From", value: ret.createdByName ?? "—" },
                  ...ret.logistics.map((fact) => (fact.label === "Date" ? { label: "Date", value: dayLabel(fact.value) ?? fact.value } : fact)),
                ].map((fact, index) => (
                  <View key={fact.label}>
                    {index > 0 ? <RowSeparator /> : null}
                    <View className="min-h-[44px] flex-row items-start gap-item px-margin py-item">
                      <Text className="w-[104px] text-muted-foreground">{fact.label}</Text>
                      <Text className="flex-1 text-right font-body-semibold">{fact.value}</Text>
                    </View>
                  </View>
                ))}
                <SectionTitle>{`Items (${ret.items.length})`}</SectionTitle>
                {pricing && pricing.length === 0 ? <Text className="px-margin pb-item text-muted-foreground">No returnable items to price.</Text> : null}
              </View>
            ) : null}
          </View>
        }
        ListFooterComponent={
          ret ? (
            <View>
              {ret.money ? (
                <View className="mx-margin mt-item rounded-card bg-card p-inset">
                  <MoneyRow label="Credit subtotal" value={ret.money.subtotal} />
                  <MoneyRow label={ret.money.restockingLabel} value={ret.money.restocking} />
                  <MoneyRow label="Net credit" value={ret.money.net} strong />
                  {ret.money.pending ? <Text variant="caption">Subject to final pricing adjustment.</Text> : null}
                </View>
              ) : null}
              {formTotals ? (
                <View className="mx-margin mt-item gap-item rounded-card bg-card p-inset">
                  <Text className="font-body-semibold">{review ? "Supplier review" : "Price return"}</Text>
                  <RestockingFields
                    value={restocking}
                    onChange={(next) => {
                      setProblem(null);
                      setRestocking(next);
                    }}
                  />
                  <View>
                    <MoneyRow label="Credit subtotal" value={formTotals.subtotal} />
                    {formTotals.fee ? <MoneyRow label="Restocking fee" value={formTotals.fee} /> : null}
                    <MoneyRow label="Net credit" value={formTotals.net} strong />
                  </View>
                </View>
              ) : null}
              {actions?.canSchedule ? (
                <View className="mx-margin mt-item gap-stack rounded-card bg-card p-inset">
                  <Text className="font-body-semibold">Schedule the pickup</Text>
                  <DateField label="Pickup date" value={dayDate(pickupDay)} onChange={(date) => setPickup(isoDay(date))} />
                </View>
              ) : null}
              {ret.money && !ret.money.pending ? (
                <View className="pt-item">
                  <ListRow title="Credit memo" detail="Download it from the return on the website." opens="website" label="Credit memo" onPress={() => void WebBrowser.openBrowserAsync(ret.url)} />
                </View>
              ) : null}
            </View>
          ) : undefined
        }
      />

      {ret && actions && hasActions ? (
        <ActionBar problem={problem} saving={saving}>
          {asking ? (
            <View className="flex-1 gap-item">
              <Text className="font-body-semibold">{asking === "delete" ? "Delete this draft return? This cannot be undone." : "Reject this whole return? This cannot be undone."}</Text>
              <View className="flex-row items-center gap-stack">
                <Button
                  variant="ghost"
                  className="min-w-[96px]"
                  onPress={() => {
                    setProblem(null);
                    setAsking(null);
                  }}
                >
                  Cancel
                </Button>
                <Button variant="default" className="flex-1" onPress={() => (asking === "delete" ? void remove() : step("reject", "Return rejected"))}>
                  {asking === "delete" ? "Delete return" : "Reject return"}
                </Button>
              </View>
            </View>
          ) : (
            <>
              {actions.canDelete ? (
                <Button variant="ghost" className="min-w-[72px]" onPress={() => setAsking("delete")}>
                  Delete
                </Button>
              ) : null}
              {actions.canSubmit ? (
                <Button variant="accent" className="flex-1" onPress={() => step("submit", "Return submitted")}>
                  Submit
                </Button>
              ) : null}
              {actions.canRemind ? (
                <Button variant="tinted" className="flex-1" disabled={reminded} onPress={() => void remind()}>
                  {reminded ? "Reminder sent" : "Send reminder"}
                </Button>
              ) : null}
              {actions.canBeginReview ? (
                <Button variant="accent" className="flex-1" onPress={() => step("begin_review", "Review started")}>
                  Begin review
                </Button>
              ) : null}
              {actions.canReview ? (
                <>
                  <Button variant="ghost" className="min-w-[72px]" onPress={() => setAsking("reject")}>
                    Reject
                  </Button>
                  <Button variant="accent" className="flex-1" onPress={approve}>
                    Approve return
                  </Button>
                </>
              ) : null}
              {actions.canSchedule ? (
                <Button variant="accent" className="flex-1" onPress={() => step("schedule", "Pickup scheduled", { pickupDate: pickupDay })}>
                  Schedule pickup
                </Button>
              ) : null}
              {actions.canMarkPickedUp ? (
                <Button variant="accent" className="flex-1" onPress={() => step("picked_up", "Marked picked up")}>
                  Mark picked up
                </Button>
              ) : null}
              {actions.canPrice && pricing && pricing.length > 0 ? (
                <Button variant="accent" className="flex-1" onPress={price}>
                  Price return
                </Button>
              ) : null}
              {actions.canClose ? (
                <Button variant="accent" className="flex-1" onPress={() => step("close", "Return closed")}>
                  Close return
                </Button>
              ) : null}
            </>
          )}
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
