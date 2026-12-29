import { Stack } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { DateField } from "@/components/native/DateField";
import { ListSkeleton, LoadFailed, ScreenTitle, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  addProjectOwnerBilling,
  getProjectOwnerMoney,
  type GetProjectOwnerMoneyOutput,
  removeProjectOwnerBilling,
  setProjectOwnerPrice,
  updateProjectOwnerBilling,
} from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { dayLabel, localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { type BillingDraft, billingDraftProblem, billingInput, collectedProblem, emptyBillingDraft, exactMoney, ownerPriceProblem, typedAmount } from "@/lib/project-money";
import { dayDate, isoDay } from "@/lib/reports";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const mono = { fontVariant: ["tabular-nums" as const] };
const FAILED = "It didn't save. Check your connection and try again.";
type Owner = GetProjectOwnerMoneyOutput;
type Open = { kind: "price" } | { kind: "add" } | { kind: "collected"; id: string } | { kind: "delete"; id: string } | null;

/** A General Contractor's owner price and owner billings, as the website's Overview keeps them. */
export function ProjectOwnerScreen({ projectId }: { projectId: string }) {
  const colors = useThemeColors();
  const toast = useToast();
  const fetcher = useCallback(() => getProjectOwnerMoney({ id: projectId }), [projectId]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load the owner price. Check your connection.", "Only the General Contractor on this project keeps an owner price and owner billings.");
  const [saved, setSaved] = useState<Owner | null>(null);
  const data: Owner | null = saved ?? (load.state === "ready" ? load.data : null);

  const [open, setOpen] = useState<Open>(null);
  const [price, setPrice] = useState("");
  const [collected, setCollected] = useState("");
  const [draft, setDraft] = useState<BillingDraft>(() => emptyBillingDraft(localDay()));
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const show = (next: Open) => {
    setProblem(null);
    setOpen(next);
  };
  const edit = (change: Partial<BillingDraft>) => {
    setProblem(null);
    setDraft((current) => ({ ...current, ...change }));
  };

  const run = async (key: string, wrong: string | null, action: () => Promise<Owner>, message: string) => {
    if (busy) return false;
    if (wrong) {
      setProblem(wrong);
      return false;
    }
    setBusy(key);
    setProblem(null);
    try {
      setSaved(await action());
      success();
      toast.show({ message, symbol: "checkmark" });
      setOpen(null);
      return true;
    } catch (error) {
      setProblem(decisionFailure(error, FAILED));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const savePrice = () => run("price", ownerPriceProblem(price), () => setProjectOwnerPrice({ id: projectId, amount: typedAmount(price) }), "Owner price saved");
  const addBilling = () =>
    run("add", billingDraftProblem(draft, data?.billings.map((row) => row.number) ?? []), () => addProjectOwnerBilling(billingInput(projectId, draft)), "Owner billing recorded").then((done) => {
      if (done) setDraft(emptyBillingDraft(localDay()));
    });
  const saveCollected = (id: string, billed: number) =>
    run(`collected:${id}`, collectedProblem(collected, billed), () => updateProjectOwnerBilling({ id, today: localDay(), collected: typedAmount(collected) }), "Collected amount updated");
  const markCollected = (id: string) => run(`mark:${id}`, null, () => updateProjectOwnerBilling({ id, today: localDay() }), "Marked collected");
  const remove = (id: string) => run(`delete:${id}`, null, () => removeProjectOwnerBilling({ id }), "Billing removed");

  const alert = problem ? (
    <Text accessibilityRole="alert" className="text-destructive">
      {problem}
    </Text>
  ) : busy ? (
    <Text variant="caption">Saving…</Text>
  ) : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "Overview",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.primary,
        }}
      />
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group }]}
      >
        <View className="gap-item px-margin">
          <ScreenTitle {...(data ? { eyebrow: data.project.name } : {})}>Owner price</ScreenTitle>
          {load.state === "loading" && !data ? <ListSkeleton label="Loading the owner price" /> : null}
          {load.state === "failed" && !data ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        </View>
        {data ? (
          <View className="pt-item">
            <View className="mx-margin gap-stack rounded-card bg-card p-inset">
              <Text className="font-mono text-[28px] leading-[34px]" style={mono}>
                {data.price === null ? "Not set" : exactMoney(data.price)}
              </Text>
              <Text className="text-muted-foreground">{data.priceNote}</Text>
              {open?.kind === "price" ? (
                <View className="gap-stack">
                  <View className="gap-inline">
                    <Text variant="caption" className="font-body-semibold">Owner price ($)</Text>
                    <Input value={price} onChangeText={(text) => { setProblem(null); setPrice(text); }} keyboardType="decimal-pad" accessibilityLabel="Owner price ($)" autoFocus />
                  </View>
                  {alert}
                  <View className="flex-row gap-stack">
                    <Button variant="tinted" className="flex-1" onPress={() => show(null)}>
                      Cancel
                    </Button>
                    <Button variant="accent" className="flex-1" disabled={!!busy} accessibilityState={{ disabled: !!busy, busy: busy === "price" }} onPress={() => void savePrice()}>
                      Save
                    </Button>
                  </View>
                </View>
              ) : (
                <Button variant={data.price === null ? "accent" : "tinted"} onPress={() => { setPrice(data.price === null ? "" : String(data.price)); show({ kind: "price" }); }}>
                  {data.price === null ? "Add owner price" : "Edit owner price"}
                </Button>
              )}
            </View>

            <SectionTitle>Owner billings</SectionTitle>
            <View className="gap-item px-margin">
              <Text variant="caption">What you invoiced the owner and what you collected. It drives your Margin to Date; only your company sees it.</Text>
              <View className="flex-row gap-item">
                <View className="flex-1 gap-inline rounded-card bg-card p-inset">
                  <Text variant="caption">Billed to owner</Text>
                  <Text className="font-mono" style={mono}>
                    {exactMoney(data.billed)}
                  </Text>
                </View>
                <View className="flex-1 gap-inline rounded-card bg-card p-inset">
                  <Text variant="caption">Collected</Text>
                  <Text className="font-mono" style={mono}>
                    {exactMoney(data.collected)}
                  </Text>
                </View>
              </View>

              {open?.kind === "add" ? (
                <View className="gap-item rounded-card bg-card p-inset">
                  <Text className="font-body-semibold">New owner billing</Text>
                  <View className="gap-inline">
                    <Text variant="caption" className="font-body-semibold">Billing number (optional)</Text>
                    <Input value={draft.number} onChangeText={(number) => edit({ number })} maxLength={60} accessibilityLabel="Billing number (optional)" />
                  </View>
                  <View className="gap-inline">
                    <Text variant="caption" className="font-body-semibold">Billed amount ($)</Text>
                    <Input value={draft.billed} onChangeText={(billed) => edit({ billed })} keyboardType="decimal-pad" accessibilityLabel="Billed amount ($)" />
                  </View>
                  <DateField label="Billed on" value={dayDate(draft.billedAt)} onChange={(date) => edit({ billedAt: isoDay(date) })} />
                  <View className="gap-inline">
                    <Text variant="caption" className="font-body-semibold">Collected so far ($, optional)</Text>
                    <Input value={draft.collected} onChangeText={(text) => edit({ collected: text })} keyboardType="decimal-pad" accessibilityLabel="Collected so far ($, optional)" />
                  </View>
                  <View className="gap-inline">
                    <Text variant="caption" className="font-body-semibold">Notes (optional)</Text>
                    <Input value={draft.notes} onChangeText={(notes) => edit({ notes })} maxLength={2000} accessibilityLabel="Notes (optional)" />
                  </View>
                  {alert}
                  <View className="flex-row gap-stack">
                    <Button variant="tinted" className="flex-1" onPress={() => show(null)}>
                      Cancel
                    </Button>
                    <Button variant="accent" className="flex-1" disabled={!!busy} accessibilityState={{ disabled: !!busy, busy: busy === "add" }} onPress={() => void addBilling()}>
                      Save billing
                    </Button>
                  </View>
                </View>
              ) : (
                <Button variant="accent" onPress={() => show({ kind: "add" })}>
                  Add owner billing
                </Button>
              )}

              {data.billings.length === 0 ? <Text className="text-muted-foreground">No owner billings yet. Record each invoice you send the owner to track what is collected.</Text> : null}
              {data.billings.map((row) => {
                const editing = open?.kind === "collected" && open.id === row.id;
                const deleting = open?.kind === "delete" && open.id === row.id;
                return (
                  <View key={row.id} className="gap-stack rounded-card bg-card p-inset">
                    <View className="flex-row items-start gap-item">
                      <View className="flex-1">
                        <Text className="font-body-semibold">{row.number ? `Billing #${row.number}` : "Owner billing"}</Text>
                        <Text variant="caption">{`Billed ${dayLabel(row.billedAt) ?? row.billedAt}`}</Text>
                      </View>
                      <Text className="font-mono" style={mono}>
                        {exactMoney(row.billed)}
                      </Text>
                    </View>
                    <Text className={row.fullyCollected ? "text-muted-foreground" : ""}>
                      {row.fullyCollected
                        ? `Collected in full${row.collectedAt ? ` · ${dayLabel(row.collectedAt) ?? row.collectedAt}` : ""}`
                        : `Collected ${exactMoney(row.collected)} · ${exactMoney(row.billed - row.collected)} outstanding`}
                    </Text>
                    {row.notes ? <Text variant="caption">{row.notes}</Text> : null}
                    {editing ? (
                      <View className="gap-stack">
                        <View className="gap-inline">
                          <Text variant="caption" className="font-body-semibold">Collected ($)</Text>
                          <Input value={collected} onChangeText={(text) => { setProblem(null); setCollected(text); }} keyboardType="decimal-pad" accessibilityLabel="Collected ($)" autoFocus />
                        </View>
                        {alert}
                        <View className="flex-row gap-stack">
                          <Button variant="tinted" className="flex-1" onPress={() => show(null)}>
                            Cancel
                          </Button>
                          <Button variant="accent" className="flex-1" disabled={!!busy} accessibilityState={{ disabled: !!busy, busy: busy === `collected:${row.id}` }} onPress={() => void saveCollected(row.id, row.billed)}>
                            Save
                          </Button>
                        </View>
                      </View>
                    ) : deleting ? (
                      <View className="gap-stack">
                        <Text>Delete this owner billing record?</Text>
                        {alert}
                        <View className="flex-row gap-stack">
                          <Button variant="tinted" className="flex-1" onPress={() => show(null)}>
                            Keep it
                          </Button>
                          <Button className="flex-1" disabled={!!busy} accessibilityState={{ disabled: !!busy, busy: busy === `delete:${row.id}` }} onPress={() => void remove(row.id)}>
                            Delete billing
                          </Button>
                        </View>
                      </View>
                    ) : (
                      <View className="gap-stack">
                        {!row.fullyCollected ? (
                          <Button variant="tinted" disabled={!!busy} accessibilityState={{ disabled: !!busy, busy: busy === `mark:${row.id}` }} onPress={() => void markCollected(row.id)}>
                            Mark collected
                          </Button>
                        ) : null}
                        <View className="flex-row gap-stack">
                          <Button variant="ghost" className="flex-1" onPress={() => { setCollected(String(row.collected)); show({ kind: "collected", id: row.id }); }}>
                            Edit collected
                          </Button>
                          <Button variant="ghost" className="flex-1" onPress={() => show({ kind: "delete", id: row.id })}>
                            Delete
                          </Button>
                        </View>
                      </View>
                    )}
                  </View>
                );
              })}
              {!open ? alert : null}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
