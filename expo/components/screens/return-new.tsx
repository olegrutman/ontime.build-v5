import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";

import { Choice } from "@/components/choice";
import { DateField } from "@/components/native/DateField";
import { ActionBar, Group, OptionCard, StepBar, StepIntro } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { createReturn, getReturnBuilder } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { dayLabel, localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { exactMoney } from "@/lib/project-money";
import { dayDate, isoDay } from "@/lib/reports";
import {
  type BuilderItem,
  categoryItems,
  createReturnInput,
  detailsProblem,
  emptyReturnDraft,
  estimatedCredit,
  formatPhone,
  itemsProblem,
  lineCredit,
  logisticsProblem,
  newPick,
  type PickedItem,
  pickedItems,
  returnCategories,
  type ReturnDraft,
} from "@/lib/returns";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const mono = { fontVariant: ["tabular-nums" as const] };
const STEPS = [
  { title: "Select items", detail: "Choose the delivered items going back." },
  { title: "Return details", detail: "Give each item a reason and a condition." },
  { title: "Logistics", detail: "How the material goes back, and who to call." },
  { title: "Review", detail: "Check the return, then submit it to the supplier." },
];
type Category = ReturnType<typeof returnCategories>[number];
type Row = { key: string; category: Category } | { key: string; item: BuilderItem };

function Label({ children }: { children: string }) {
  return (
    <Text variant="caption" className="font-body-semibold">
      {children}
    </Text>
  );
}

/** The website's Create Return wizard: items, a reason and condition for each, pickup details, then review and submit. */
export function ReturnNewScreen({ projectId }: { projectId: string }) {
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const fetcher = useCallback(() => getReturnBuilder(supplierId ? { id: projectId, supplierId } : { id: projectId }), [projectId, supplierId]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load this form. Check your connection.", "This project isn't available to your account.");
  const data = load.state === "ready" ? load.data : null;
  useEffect(() => {
    if (supplierId) void refresh("quiet");
  }, [supplierId, refresh]);

  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ReturnDraft>(emptyReturnDraft);
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const supplier = data?.supplierId ?? null;
  // The list belongs to the supplier that is chosen; while another one loads, nothing is offered.
  const items = data && (!supplierId || supplier === supplierId) ? data.items : [];
  const chosen = pickedItems(items, draft.picked);
  const edit = (change: Partial<ReturnDraft>) => {
    setProblem(null);
    setDraft((current) => ({ ...current, ...change }));
  };
  const editPick = (itemId: string, change: Partial<PickedItem>) => {
    setProblem(null);
    setDraft((current) => ({ ...current, picked: { ...current.picked, [itemId]: { ...(current.picked[itemId] ?? newPick()), ...change } } }));
  };
  const toggle = (itemId: string) => {
    setProblem(null);
    setDraft((current) => {
      const picked = { ...current.picked };
      if (picked[itemId]) delete picked[itemId];
      else picked[itemId] = newPick();
      return { ...current, picked };
    });
  };

  const stepProblem = () => (!data ? "The form hasn't loaded yet." : step === 0 ? itemsProblem(items, draft) : step === 1 ? detailsProblem({ items, conditions: data.conditions }, draft) : step === 2 ? logisticsProblem(draft) : null);
  const next = () => {
    const wrong = stepProblem();
    if (wrong) return setProblem(wrong);
    setProblem(null);
    setStep((current) => current + 1);
  };
  const back = () => {
    setProblem(null);
    if (step === 0 && category) return setCategory(null);
    if (step === 0) return router.back();
    setStep((current) => current - 1);
  };
  const submit = async () => {
    if (saving || !data || !supplier) return;
    const wrong = itemsProblem(items, draft) ?? detailsProblem({ items, conditions: data.conditions }, draft) ?? logisticsProblem(draft);
    if (wrong) return setProblem(wrong);
    setSaving(true);
    setProblem(null);
    try {
      const created = await createReturn(createReturnInput(projectId, supplier, items, draft));
      success();
      toast.show({ message: `${created.number} submitted`, symbol: "checkmark" });
      router.replace({ pathname: "/return/[id]", params: { id: created.id } });
    } catch (error) {
      setProblem(decisionFailure(error, "The return wasn't submitted. Check your connection and try again."));
      setSaving(false);
    }
  };

  const rows: Row[] =
    !data || data.blocked
      ? []
      : step === 0 && !category
        ? returnCategories(items, draft.picked).map((entry) => ({ key: `c-${entry.category}`, category: entry }))
        : step === 0 && category
          ? categoryItems(items, category, query).map((item) => ({ key: item.id, item }))
          : step === 1 || step === 3
            ? chosen.map((item) => ({ key: item.id, item }))
            : [];
  const credit = data ? estimatedCredit({ items, showPrices: data.showPrices }, draft) : null;
  const current = STEPS[step] ?? STEPS[0];

  const renderRow = ({ item: row }: { item: Row }) => {
    if ("category" in row) {
      const entry = row.category;
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${entry.label}, ${entry.count} items${entry.picked ? `, ${entry.picked} selected` : ""}`}
          onPress={() => {
            setCategory(entry.category);
            setQuery("");
          }}
          className="min-h-[64px] flex-row items-center gap-item rounded-card bg-card p-inset active:bg-secondary"
        >
          <View className="flex-1">
            <Text className="font-body-semibold">{entry.label}</Text>
            <Text variant="caption">{`${entry.count} item${entry.count === 1 ? "" : "s"}`}</Text>
          </View>
          {entry.picked > 0 ? (
            <View className="min-w-[24px] items-center rounded-full bg-accent px-2 py-[2px]">
              <Text className="font-mono text-[13px] leading-[18px] text-accent-foreground" style={mono}>
                {entry.picked}
              </Text>
            </View>
          ) : null}
        </Pressable>
      );
    }
    const item = row.item;
    const pick = draft.picked[item.id];
    if (step === 0) {
      return (
        <View className="gap-stack">
          <OptionCard
            many
            title={item.description}
            detail={[item.poNumber, `${item.available} ${item.uom} available`, item.unitPrice != null ? `${exactMoney(item.unitPrice)} each` : null].filter(Boolean).join(" · ")}
            selected={!!pick}
            onPress={() => toggle(item.id)}
          />
          {pick ? (
            <View className="flex-row items-center gap-item pl-inset">
              <View className="flex-1">
                <Label>{`Return qty (${item.uom})`}</Label>
              </View>
              <Input
                className="w-[112px] bg-card"
                keyboardType="decimal-pad"
                value={pick.qty}
                onChangeText={(qty) => editPick(item.id, { qty })}
                accessibilityLabel={`Return quantity for ${item.description}`}
              />
            </View>
          ) : null}
        </View>
      );
    }
    if (!pick || !data) return <View />;
    const credited = lineCredit(item, pick);
    if (step === 3) {
      return (
        <View className="gap-inline rounded-card bg-card p-inset">
          <Text className="font-body-semibold">{item.description}</Text>
          <Text variant="caption">{[`${pick.qty} ${item.uom}`, data.reasons.find((reason) => reason.value === pick.reason)?.label ?? "—", pick.condition].join(" · ")}</Text>
          {credited ? (
            <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
              {`Line credit ${credited}`}
            </Text>
          ) : null}
        </View>
      );
    }
    const needsNotes = data.conditions.find((condition) => condition.value === pick.condition)?.needsNotes;
    return (
      <View className="gap-stack rounded-card bg-card p-inset">
        <Text className="font-body-semibold">{item.description}</Text>
        <Text variant="caption">{`×${pick.qty} ${item.uom}`}</Text>
        <Label>Reason</Label>
        <View accessibilityRole="radiogroup" accessibilityLabel={`Reason for ${item.description}`} className="flex-row flex-wrap gap-stack">
          {data.reasons.map((reason) => (
            <View key={reason.value} className="min-w-[45%] flex-1">
              <Choice
                label={reason.label}
                selected={pick.reason === reason.value}
                onPress={() => editPick(item.id, { reason: reason.value, ...(reason.value !== "Wrong" ? { wrongType: "" } : {}), ...(reason.value !== "Other" ? { reasonNotes: "" } : {}) })}
              />
            </View>
          ))}
        </View>
        {pick.reason === "Wrong" ? (
          <>
            <Label>Whose error?</Label>
            <View accessibilityRole="radiogroup" accessibilityLabel={`Whose error for ${item.description}`} className="gap-stack">
              {data.wrongTypes.map((type) => (
                <OptionCard key={type.value} title={type.label} selected={pick.wrongType === type.value} onPress={() => editPick(item.id, { wrongType: type.value })} />
              ))}
            </View>
          </>
        ) : null}
        {pick.reason === "Other" ? (
          <>
            <Label>Explain the reason</Label>
            <Input
              className="min-h-[88px] bg-background"
              multiline
              textAlignVertical="top"
              maxLength={1000}
              value={pick.reasonNotes}
              onChangeText={(reasonNotes) => editPick(item.id, { reasonNotes })}
              accessibilityLabel={`Reason notes for ${item.description}`}
            />
          </>
        ) : null}
        <Label>Condition</Label>
        <View accessibilityRole="radiogroup" accessibilityLabel={`Condition of ${item.description}`} className="flex-row flex-wrap gap-stack">
          {data.conditions.map((condition) => (
            <View key={condition.value} className="min-w-[30%] flex-1">
              <Choice label={condition.value} selected={pick.condition === condition.value} onPress={() => editPick(item.id, { condition: condition.value })} />
            </View>
          ))}
        </View>
        {needsNotes ? (
          <>
            <Label>Describe the condition</Label>
            <Input
              className="min-h-[88px] bg-background"
              multiline
              textAlignVertical="top"
              maxLength={1000}
              value={pick.conditionNotes}
              onChangeText={(conditionNotes) => editPick(item.id, { conditionNotes })}
              accessibilityLabel={`Condition notes for ${item.description}`}
            />
          </>
        ) : null}
        {credited ? (
          <Text className="font-mono text-[15px] leading-[20px]" style={mono}>
            {`Line credit ${credited}`}
          </Text>
        ) : null}
      </View>
    );
  };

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
        data={rows}
        keyExtractor={(row) => row.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        renderItem={renderRow}
        ListHeaderComponent={
          <View className="pb-item">
            <StepIntro {...(data ? { eyebrow: data.project.name } : {})} title="Create Return" detail={current?.detail ?? ""} />
            {load.state === "loading" ? <ListSkeleton label="Loading the form" /> : null}
            {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            {data?.blocked ? <Text className="pt-group">{data.blocked}</Text> : null}
            {data && !data.blocked ? (
              <View>
                <View className="gap-inline pt-item">
                  <StepBar step={step + 1} total={STEPS.length} />
                  <Text variant="caption" className="font-body-semibold">{`Step ${step + 1} of ${STEPS.length} · ${current?.title ?? ""}`}</Text>
                </View>
                {step === 0 ? (
                  <View>
                    {data.suppliers.length > 1 ? (
                      <Group title="Supplier">
                        <View accessibilityRole="radiogroup" accessibilityLabel="Supplier" className="gap-stack">
                          {data.suppliers.map((option) => (
                            <OptionCard
                              key={option.id}
                              title={option.name}
                              selected={(supplierId ?? supplier) === option.id}
                              onPress={() => {
                                if ((supplierId ?? supplier) === option.id) return;
                                setSupplierId(option.id);
                                setCategory(null);
                                edit({ picked: {} });
                              }}
                            />
                          ))}
                        </View>
                      </Group>
                    ) : (
                      <Text className="pt-item text-muted-foreground">{`Supplier: ${data.suppliers[0]?.name ?? "—"}`}</Text>
                    )}
                    {chosen.length > 0 ? <Text className="pt-item font-body-semibold">{`${chosen.length} item${chosen.length === 1 ? "" : "s"} selected`}</Text> : null}
                    {supplierId && supplier !== supplierId ? <ListSkeleton label="Loading the delivered items" /> : null}
                    {supplier && (!supplierId || supplier === supplierId) && items.length === 0 ? <Text className="pt-item text-muted-foreground">No delivered items available for return.</Text> : null}
                    {!supplier && !supplierId ? <Text className="pt-item text-muted-foreground">Choose a supplier to see what was delivered.</Text> : null}
                    {category ? (
                      <View className="gap-stack pt-item">
                        <Text className="font-body-semibold">{items.find((item) => item.category === category)?.categoryLabel ?? category}</Text>
                        <Input
                          className="bg-card"
                          value={query}
                          onChangeText={setQuery}
                          placeholder="Search items or PO number…"
                          accessibilityLabel="Search items or PO number"
                          autoCorrect={false}
                          autoCapitalize="none"
                          returnKeyType="search"
                          clearButtonMode="while-editing"
                        />
                      </View>
                    ) : items.length > 0 ? (
                      <Text variant="caption" className="pt-item font-body-semibold uppercase tracking-wide">
                        Categories
                      </Text>
                    ) : null}
                  </View>
                ) : null}
                {step === 2 ? (
                  <View>
                    <Group title="Pickup type">
                      <View accessibilityRole="radiogroup" accessibilityLabel="Pickup type" className="flex-row gap-stack">
                        {data.pickupTypes.map((type) => (
                          <Choice key={type} label={type} selected={draft.pickupType === type} onPress={() => edit({ pickupType: type })} />
                        ))}
                      </View>
                    </Group>
                    <Group title="Urgency">
                      <View accessibilityRole="radiogroup" accessibilityLabel="Urgency" className="flex-row flex-wrap gap-stack">
                        {data.urgencies.map((urgency) => (
                          <View key={urgency} className="min-w-[45%] flex-1">
                            <Choice label={urgency} selected={draft.urgency === urgency} onPress={() => edit({ urgency })} />
                          </View>
                        ))}
                      </View>
                    </Group>
                    <Group title="Pickup date (optional)">
                      {draft.pickupDate ? (
                        <View className="gap-stack">
                          <DateField label="Pickup date" value={dayDate(draft.pickupDate)} onChange={(date) => edit({ pickupDate: isoDay(date) })} />
                          <Button variant="ghost" onPress={() => edit({ pickupDate: null })}>
                            Remove pickup date
                          </Button>
                        </View>
                      ) : (
                        <Button variant="tinted" onPress={() => edit({ pickupDate: localDay() })}>
                          Add a pickup date
                        </Button>
                      )}
                    </Group>
                    <Group title="Contact name">
                      <Input className="bg-card" value={draft.contactName} onChangeText={(contactName) => edit({ contactName })} maxLength={200} accessibilityLabel="Contact name" textContentType="name" />
                    </Group>
                    <Group title="Contact phone">
                      <Input
                        className="bg-card"
                        keyboardType="phone-pad"
                        value={draft.contactPhone}
                        onChangeText={(text) => edit({ contactPhone: formatPhone(text) })}
                        placeholder="(555)555-5555"
                        accessibilityLabel="Contact phone"
                      />
                    </Group>
                    <Group title="Site instructions (optional)">
                      <Input
                        className="min-h-[88px] bg-card"
                        multiline
                        textAlignVertical="top"
                        maxLength={2000}
                        value={draft.instructions}
                        onChangeText={(instructions) => edit({ instructions })}
                        accessibilityLabel="Site instructions"
                      />
                    </Group>
                  </View>
                ) : null}
                {step === 3 ? (
                  <View className="gap-inline pt-item">
                    <Text>{`Pickup: ${draft.pickupType}${draft.pickupDate ? ` on ${dayLabel(draft.pickupDate)}` : " — date TBD"}`}</Text>
                    <Text>{`Urgency: ${draft.urgency}`}</Text>
                    <Text>{`Contact: ${draft.contactName.trim()} • ${draft.contactPhone}`}</Text>
                    {draft.instructions.trim() ? <Text>{`Instructions: ${draft.instructions.trim()}`}</Text> : null}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={step === 0 && category ? <Text className="text-muted-foreground">No items match your search.</Text> : undefined}
        ListFooterComponent={
          data && !data.blocked && step === 3 ? (
            <View className="gap-item pt-item">
              <View className="rounded-card bg-card p-inset">
                {credit != null ? (
                  <View className="min-h-[32px] flex-row items-center gap-item">
                    <Text className="flex-1 text-muted-foreground">Credit subtotal</Text>
                    <Text className="font-mono" style={mono}>
                      {exactMoney(credit)}
                    </Text>
                  </View>
                ) : null}
                <View className="min-h-[32px] flex-row items-center gap-item">
                  <Text className="flex-1 text-muted-foreground">Restocking fee</Text>
                  <Text variant="caption">Pending supplier review</Text>
                </View>
                {credit != null ? (
                  <View className="min-h-[32px] flex-row items-center gap-item">
                    <Text className="flex-1 font-body-semibold">Estimated credit total</Text>
                    <Text className="font-mono font-body-semibold" style={mono}>
                      {exactMoney(credit)}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text variant="caption">Final credit amount will be confirmed by the supplier after review.</Text>
            </View>
          ) : undefined
        }
      />
      {data && !data.blocked ? (
        <ActionBar problem={problem} saving={saving}>
          <Button variant="ghost" className="min-w-[96px]" onPress={back}>
            {step === 0 && !category ? "Cancel" : step === 0 ? "Categories" : "Back"}
          </Button>
          {step < 3 ? (
            <Button variant="accent" className="flex-1" onPress={next}>
              Next
            </Button>
          ) : (
            <Button variant="accent" className="flex-1" onPress={() => void submit()}>
              Submit Return
            </Button>
          )}
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
