import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionBar, Group, OptionCard, StepBar, StepIntro } from "@/components/order-create-parts";
import { Field } from "@/components/order-pricing";
import { Pill } from "@/components/pill";
import { QuantityFields } from "@/components/po-builder-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { createPurchaseOrder, getPurchaseOrderBuilder, getPurchaseOrderEdit, previewPurchaseOrder, updatePurchaseOrder } from "@/lib/api.gen";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { formatMoney } from "@/lib/order-review";
import {
  type DraftLine,
  LAST_STEP,
  type PoBuilder,
  type PoDraft,
  type Preview,
  type PreviewLine,
  STEPS,
  builderKey,
  changeLine,
  chooseSupplier,
  clearPack,
  closeSession,
  draftRequest,
  openSession,
  removeLine,
  startingDraft,
  stepProblem,
  updateDraft,
  useSession,
} from "@/lib/po-builder";
import { itemCount } from "@/lib/purchase-orders";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };
type Set = (update: (draft: PoDraft) => PoDraft) => void;

function Facts({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <View className="rounded-card bg-card px-inset">
      {rows.map((fact, index) => (
        <View key={fact.label} className={cn("min-h-[44px] flex-row items-start gap-item py-item", index > 0 && "border-t-hairline border-border")}>
          <Text className="w-[112px] text-muted-foreground">{fact.label}</Text>
          <Text className="flex-1 text-right font-body-semibold">{fact.value}</Text>
        </View>
      ))}
    </View>
  );
}

function DeliveryStep({ builder, draft, set }: { builder: PoBuilder; draft: PoDraft; set: Set }) {
  const locked = draft.lines.length > 0;
  const only = builder.suppliers.length === 1 ? builder.suppliers[0] : null;
  return (
    <View>
      <StepIntro title={builder.editing ? `Edit ${builder.editing.number}` : "New Purchase Order"} detail="Set delivery details before adding items." />
      <View className="pt-group">
        <Facts
          rows={[
            { label: "Project", value: builder.project.name },
            { label: "Delivery address", value: builder.project.address ?? "No address set" },
            ...(only ? [{ label: "Supplier", value: only.name }] : []),
          ]}
        />
      </View>
      {builder.suppliers.length === 0 ? (
        <View className="mt-item rounded-card bg-amber-100 p-inset dark:bg-amber-950">
          <Text className="font-body-semibold text-amber-900 dark:text-amber-300">No supplier available</Text>
          <Text className="text-[15px] leading-[20px] text-amber-900 dark:text-amber-300">Add a supplier to the project team first.</Text>
        </View>
      ) : null}
      {builder.suppliers.length > 1 ? (
        <Group title="Supplier" note={locked ? "Remove the items to order from another supplier." : null}>
          <View accessibilityRole="radiogroup" accessibilityLabel="Supplier" className="gap-stack">
            {builder.suppliers.map((supplier) => (
              <OptionCard
                key={supplier.id}
                title={supplier.name}
                detail={supplier.note}
                selected={draft.supplierId === supplier.id}
                disabled={locked && draft.supplierId !== supplier.id}
                onPress={() => set((current) => chooseSupplier(current, supplier.id))}
              />
            ))}
          </View>
        </Group>
      ) : null}
      <View className="gap-item pt-group">
        <Field
          label="Requested delivery day (optional)"
          placeholder="Such as 6/18/2027"
          value={draft.dayText}
          onChangeText={(dayText) => set((current) => ({ ...current, dayText }))}
          keyboardType="numbers-and-punctuation"
        />
        <Field
          label="Notes (optional)"
          placeholder="Delivery instructions, gate codes, etc."
          value={draft.notes}
          onChangeText={(notes) => set((current) => ({ ...current, notes }))}
          multiline
          maxLength={2000}
          className="min-h-[88px]"
          textAlignVertical="top"
        />
      </View>
    </View>
  );
}

/** One item: what it is and how many. A tap opens its quantity, note and Remove. */
function ItemRow({ line, own, open, onToggle, onChange, onRemove }: { line: PreviewLine; own: DraftLine; open: boolean; onToggle: () => void; onChange: (patch: Partial<DraftLine>) => void; onRemove: () => void }) {
  const edit = line.edit;
  const engineered = edit.kind === "engineered";
  const byPackage = own.byPackage ?? edit.kind === "package";
  return (
    <View className="rounded-card bg-card">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={[line.name, line.quantity, line.tag, line.total != null ? formatMoney(line.total) : null].filter(Boolean).join(", ")}
        accessibilityHint={open ? "Closes this item" : "Opens this item's quantity and note"}
        onPress={onToggle}
        className="gap-inline rounded-card p-inset active:bg-secondary"
      >
        <View className="flex-row items-start gap-item">
          <Text className="flex-1 font-body-semibold">{line.name}</Text>
          {line.total != null ? (
            <Text className="font-mono text-[15px] leading-[22px]" style={mono}>
              {formatMoney(line.total)}
            </Text>
          ) : null}
        </View>
        {line.detail ? <Text variant="caption">{line.detail}</Text> : null}
        <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
          {[line.quantity, line.unitPrice != null ? `@ ${formatMoney(line.unitPrice)}/${edit.unit}` : null].filter(Boolean).join(" ")}
        </Text>
        {line.note ? <Text variant="caption">{line.note}</Text> : null}
        {line.tag ? (
          <View className="flex-row pt-inline">
            <Pill tone={line.tag === "Est." ? "green" : "amber"}>{line.tag}</Pill>
          </View>
        ) : null}
      </Pressable>
      {open ? (
        <View className="gap-item border-t-hairline border-border p-inset">
          <QuantityFields
            product={{ packageName: edit.packageName, packageSize: edit.packageSize, engineered, unit: edit.unit }}
            quantity={{ byPackage, count: own.count, lengthFt: own.lengthFt ?? edit.lengthFt ?? 12, note: own.note ?? line.note ?? "" }}
            whole={edit.whole}
            canSwitch={edit.canSwitch}
            onChange={(next) =>
              onChange({
                count: next.count,
                note: next.note,
                ...(engineered ? { lengthFt: next.lengthFt } : {}),
                ...(edit.canSwitch ? { byPackage: next.byPackage } : {}),
              })
            }
          />
          <Button variant="ghost" className="self-start" onPress={onRemove}>
            Remove item
          </Button>
        </View>
      ) : null}
    </View>
  );
}

function Money({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-baseline">
      <Text className={cn("flex-1", strong ? "font-body-semibold" : "text-muted-foreground")}>{label}</Text>
      <Text className={cn("font-mono", strong && "text-[22px] leading-[28px]")} style={mono}>
        {value}
      </Text>
    </View>
  );
}

/**
 * The website's purchase order wizard: delivery, items from an estimate pack or the catalog, review, then Create PO
 * (or Create & Send). Editing a draft uses the same three steps. Names, prices and totals come from the server's
 * preview of what the phone holds.
 */
export function PurchaseOrderBuilderScreen({ mode, id }: { mode: "new" | "edit"; id: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const scroll = useRef<ScrollViewInstance>(null);
  const key = builderKey(mode, id);
  const fetcher = useCallback(() => (mode === "new" ? getPurchaseOrderBuilder({ id }) : getPurchaseOrderEdit({ id })), [mode, id]);
  const { load, refresh } = useLoad(
    fetcher,
    "Couldn't load the purchase order builder. Check your connection.",
    mode === "new" ? "This project isn't available to your account." : "This purchase order can't be edited from here.",
  );
  const builder = load.state === "ready" ? load.data : null;
  const session = useSession(key);
  const draft = session?.draft ?? null;

  // The draft starts once, from the first answer; later refreshes never reset what the person has built.
  const opened = useRef(false);
  useEffect(() => {
    if (!builder || opened.current) return;
    opened.current = true;
    openSession(key, { projectId: builder.project.id, editingId: builder.editing?.id ?? null, suppliers: builder.suppliers, draft: startingDraft(builder) });
  }, [builder, key]);
  useEffect(() => () => closeSession(key), [key]);

  const [step, setStep] = useState(1);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [openLine, setOpenLine] = useState<string | null>(null);

  // The server's reading of the draft: names, quantities in words, prices and totals.
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewFailed, setPreviewFailed] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const projectId = builder?.project.id ?? null;
  const editingId = builder?.editing?.id ?? null;
  const asked = draft && draft.supplierId && draft.lines.length > 0 ? JSON.stringify(draftRequest(draft)) : null;
  const latest = useRef(0);
  useEffect(() => setProblem(null), [asked]);
  useEffect(() => {
    if (!asked || !projectId) {
      setPreview(null);
      setPreviewFailed(null);
      return;
    }
    const mine = ++latest.current;
    const timer = setTimeout(() => {
      previewPurchaseOrder({ id: projectId, ...(editingId ? { editing: editingId } : {}), ...JSON.parse(asked) })
        .then((next) => {
          if (mine !== latest.current) return;
          setPreview(next);
          setPreviewFailed(null);
        })
        .catch((error: unknown) => {
          if (mine === latest.current) setPreviewFailed(decisionFailure(error, "Couldn't load the items. Check your connection."));
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [asked, projectId, editingId, retry]);

  const set: Set = (update) => {
    setProblem(null);
    updateDraft(key, update);
  };
  const go = (next: number) => {
    setProblem(null);
    setAsking(false);
    setStep(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const next = () => {
    if (!builder || !draft) return;
    const wrong = stepProblem(builder, draft, step);
    if (wrong) setProblem(wrong);
    else go(step + 1);
  };
  const browse = (packs: boolean) => {
    if (!builder || !draft) return;
    const wrong = stepProblem(builder, draft, 1);
    if (wrong) return setProblem(wrong);
    router.push({ pathname: "/purchase-order-catalog/[key]", params: packs ? { key, packs: "1" } : { key } });
  };
  const remove = (line: PreviewLine) => {
    if (!draft) return;
    const before = draft;
    tick();
    setOpenLine(null);
    set((current) => removeLine(current, line.key));
    toast.show({ message: "Item removed", symbol: "trash", action: { label: "Undo", onPress: () => updateDraft(key, () => before) } });
  };
  const save = async (send: boolean) => {
    if (!builder || !draft || saving) return;
    const wrong = stepProblem(builder, draft, LAST_STEP);
    if (wrong) return setProblem(wrong);
    setSaving(true);
    setProblem(null);
    try {
      const request = draftRequest(draft);
      const saved = mode === "new" ? await createPurchaseOrder({ id: builder.project.id, ...(send ? { send: true } : {}), ...request }) : await updatePurchaseOrder({ id, ...request });
      success();
      toast.show({ message: saved.message, symbol: "checkmark" });
      if (mode === "new") {
        // The new purchase order replaces the builder, so Back from it returns to the project's list.
        router.dismissTo({ pathname: "/purchase-orders/[projectId]", params: { projectId: builder.project.id } });
        router.push({ pathname: "/purchase-order/[id]", params: { id: saved.id } });
      } else router.back();
    } catch (error) {
      setProblem(decisionFailure(error, "Nothing was saved. Check your connection and try again."));
      setSaving(false);
      setAsking(false);
    }
  };

  const usable = !!builder && builder.canCreate && !!draft;
  const supplier = builder?.suppliers.find((entry) => entry.id === draft?.supplierId) ?? null;
  const lines = preview?.lines ?? [];
  const totals = preview?.totals ?? null;
  const ownLine = (lineKey: string) => draft?.lines.find((line) => line.key === lineKey) ?? null;
  const waitingOnPreview = !!asked && !preview && !previewFailed;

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
      <ScrollView
        ref={scroll}
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (usable ? 0 : insets.bottom) + space.group }]}
      >
        <View className="px-margin">
          {load.state === "loading" ? <ListSkeleton label="Loading the purchase order builder" /> : null}
          {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          {builder && !builder.canCreate ? <Text>{builder.blocked ?? "Your account can't create purchase orders on this project."}</Text> : null}
          {usable && builder && draft ? (
            <View>
              <View className="flex-row flex-wrap items-center gap-stack pb-stack">
                <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                  {`Step ${step} of ${LAST_STEP} · ${STEPS[step - 1] ?? ""}`}
                </Text>
                <Pill>{builder.editing ? "Edit purchase order" : "Purchase order"}</Pill>
              </View>
              <StepBar step={step} total={LAST_STEP} />
              <View className="pt-inset">
                {step === 1 ? <DeliveryStep builder={builder} draft={draft} set={set} /> : null}

                {step === 2 ? (
                  <View>
                    <StepIntro title={`Order items${draft.lines.length > 0 ? ` (${draft.lines.length})` : ""}`} detail={supplier ? `From ${supplier.name}.` : undefined} />
                    {draft.pack ? (
                      <View className="mt-item flex-row items-center gap-item rounded-card bg-secondary p-item">
                        <Text className="flex-1 text-[15px] leading-[20px]">
                          {`Pack: "${draft.pack.name}"${draft.packModified ? " · changed" : ""}`}
                        </Text>
                        <Button variant="ghost" onPress={() => set(clearPack)}>
                          Clear
                        </Button>
                      </View>
                    ) : null}
                    {draft.lines.length === 0 ? (
                      <View className="gap-item pt-group">
                        <Text className="font-body-semibold">No items yet</Text>
                        <Text className="text-muted-foreground">
                          {supplier?.hasEstimate ? "Load a pack from the approved estimate, or add items from the catalog." : "Add items from the supplier's catalog."}
                        </Text>
                      </View>
                    ) : null}
                    {waitingOnPreview ? <ListSkeleton label="Loading the items" /> : null}
                    {previewFailed ? <LoadFailed message={previewFailed} onRetry={() => setRetry((count) => count + 1)} /> : null}
                    {draft.lines.length > 0 && lines.length > 0 ? (
                      <View className="gap-stack pt-item">
                        {lines.map((line) => {
                          const own = ownLine(line.key);
                          return own ? (
                            <ItemRow
                              key={line.key}
                              line={line}
                              own={own}
                              open={openLine === line.key}
                              onToggle={() => setOpenLine(openLine === line.key ? null : line.key)}
                              onChange={(patch) => set((current) => changeLine(current, line.key, patch))}
                              onRemove={() => remove(line)}
                            />
                          ) : null;
                        })}
                      </View>
                    ) : null}
                    <View className="gap-stack pt-item">
                      {supplier?.hasEstimate && draft.lines.length === 0 ? (
                        <Button variant="tinted" onPress={() => browse(true)}>
                          From estimate
                        </Button>
                      ) : null}
                      <Button variant="tinted" onPress={() => browse(false)}>
                        {draft.lines.length === 0 ? "Add from catalog" : "Add Another Item"}
                      </Button>
                    </View>
                    {totals && draft.lines.length > 0 ? (
                      <View className="mt-item gap-inline rounded-card bg-card p-inset">
                        {totals.estimate > 0 ? <Money label="Estimate items" value={formatMoney(totals.estimate)} /> : null}
                        {totals.additional > 0 ? <Money label="Additional items" value={formatMoney(totals.additional)} /> : null}
                        <Money label="Subtotal" value={totals.unpriced === lines.length ? "Awaiting price" : formatMoney(totals.subtotal)} strong />
                        {totals.unpriced > 0 ? (
                          <Text variant="caption" className="text-amber-800 dark:text-amber-300">
                            {`${itemCount(totals.unpriced)} ${totals.unpriced === 1 ? "needs" : "need"} supplier pricing`}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {step === 3 ? (
                  <View>
                    <StepIntro title="Review Order" detail="Confirm details before submitting." />
                    <View className="pt-group">
                      <Facts
                        rows={[
                          { label: "Project", value: builder.project.name },
                          { label: "Supplier", value: supplier?.name ?? "—" },
                          { label: "Delivery", value: preview?.delivery ?? (draft.dayText.trim() || "Not set") },
                          ...(draft.pack ? [{ label: "Estimate pack", value: draft.pack.name }] : []),
                          ...(draft.notes.trim() ? [{ label: "Notes", value: draft.notes.trim() }] : []),
                        ]}
                      />
                    </View>
                    <Group title={`Items · ${draft.lines.length}`}>
                      {waitingOnPreview ? <ListSkeleton label="Loading the items" /> : null}
                      {previewFailed ? <LoadFailed message={previewFailed} onRetry={() => setRetry((count) => count + 1)} /> : null}
                      {lines.length > 0 ? (
                        <View className="rounded-card bg-card px-inset">
                          {lines.map((line, index) => (
                            <View key={line.key} className={cn("flex-row gap-item py-item", index > 0 && "border-t-hairline border-border")}>
                              <View className="flex-1">
                                <Text className="font-body-semibold">{line.name}</Text>
                                {line.detail ? <Text variant="caption">{line.detail}</Text> : null}
                                <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
                                  {line.quantity}
                                </Text>
                              </View>
                              {builder.priceHidden ? null : (
                                <Text className="font-mono text-[15px] leading-[22px]" style={mono}>
                                  {line.total != null ? formatMoney(line.total) : "—"}
                                </Text>
                              )}
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </Group>
                    {builder.priceHidden ? (
                      <Text className="pt-item text-muted-foreground">Pricing is managed by another company and isn't shown to you.</Text>
                    ) : totals ? (
                      <View className="mt-item gap-item rounded-card bg-card p-inset">
                        <Money label="Subtotal" value={formatMoney(totals.subtotal)} />
                        <Field
                          label="Sales tax (%)"
                          value={draft.taxText ?? String(totals.taxPercent)}
                          onChangeText={(taxText) => set((current) => ({ ...current, taxText }))}
                          keyboardType="decimal-pad"
                        />
                        <Money label={`Sales tax (${totals.taxPercent}%)`} value={formatMoney(totals.tax)} />
                        <Money label="Total" value={formatMoney(totals.total)} strong />
                        {totals.unpriced > 0 ? <Text variant="caption">{`${itemCount(totals.unpriced)} still waiting on the supplier's price; the total grows once they are priced.`}</Text> : null}
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
      {usable && builder ? (
        <ActionBar problem={problem} saving={saving}>
          {step < LAST_STEP ? (
            <>
              {step > 1 ? (
                <Button variant="ghost" className="min-w-[96px]" onPress={() => go(step - 1)}>
                  Back
                </Button>
              ) : null}
              <Button variant="accent" className="flex-1" onPress={next}>
                {step === 1 ? "Continue" : "Review order"}
              </Button>
            </>
          ) : asking && builder.sendLabel ? (
            <View className="flex-1 gap-stack">
              <Text className="font-body-semibold">{`${builder.sendLabel}?`}</Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">
                {builder.sendLabel === "Send for Approval"
                  ? "The purchase order is created and goes for approval right away."
                  : "The purchase order is created and sent on right away: to the supplier, or for approval where this project asks for it."}
              </Text>
              <View className="flex-row items-center gap-stack">
                <Button variant="ghost" className="min-w-[96px]" onPress={() => setAsking(false)}>
                  Cancel
                </Button>
                <Button variant="accent" className="flex-1" onPress={() => void save(true)}>
                  {builder.sendLabel}
                </Button>
              </View>
            </View>
          ) : (
            <View className="flex-1 gap-stack">
              {builder.sendLabel ? (
                <Button variant="accent" onPress={() => (stepProblem(builder, draft!, LAST_STEP) ? void save(true) : setAsking(true))}>
                  {builder.sendLabel}
                </Button>
              ) : null}
              <View className="flex-row items-center gap-stack">
                <Button variant="ghost" className="min-w-[96px]" onPress={() => go(step - 1)}>
                  Back
                </Button>
                <Button variant={builder.sendLabel ? "tinted" : "accent"} className="flex-1" onPress={() => void save(false)}>
                  {builder.saveLabel}
                </Button>
              </View>
            </View>
          )}
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
