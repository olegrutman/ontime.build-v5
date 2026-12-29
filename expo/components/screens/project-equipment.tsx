import { Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { DateField } from "@/components/native/DateField";
import { ListSkeleton, LoadFailed, ScreenTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { addEquipmentCost, getEquipmentCostDocument, getProjectEquipment, type GetProjectEquipmentOutput, removeEquipmentCost } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { localDay } from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { photosAvailable, pickPhotos, preparePhoto, type PickedPhoto } from "@/lib/photos";
import { emptyEquipmentDraft, type EquipmentDraft, equipmentDraftProblem, equipmentInput, exactMoney } from "@/lib/project-money";
import { dayDate, isoDay } from "@/lib/reports";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const mono = { fontVariant: ["tabular-nums" as const] };
type Equipment = GetProjectEquipmentOutput;

/** A day that can be left empty: a button adds it, and it can be taken off again. */
function OptionalDay({ label, value, start, onChange }: { label: string; value: string | null; start: string; onChange: (day: string | null) => void }) {
  if (!value) {
    return (
      <Button variant="tinted" onPress={() => onChange(start)}>
        {`Add ${label.toLowerCase()} date`}
      </Button>
    );
  }
  return (
    <View className="gap-inline">
      <DateField label={label} value={dayDate(value)} onChange={(date) => onChange(isoDay(date))} />
      <Button variant="ghost" onPress={() => onChange(null)}>
        {`Remove ${label.toLowerCase()} date`}
      </Button>
    </View>
  );
}

/** The website's Equipment cost card: what the company spent on rented equipment here, private to it, with a form to log one more. */
export function ProjectEquipmentScreen({ projectId }: { projectId: string }) {
  const colors = useThemeColors();
  const toast = useToast();
  const fetcher = useCallback(() => getProjectEquipment({ id: projectId, today: localDay() }), [projectId]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load the equipment costs. Check your connection.", "This project isn't available to your account.");
  const [saved, setSaved] = useState<Equipment | null>(null);
  const data: Equipment | null = saved ?? (load.state === "ready" ? load.data : null);

  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<EquipmentDraft>(() => emptyEquipmentDraft(localDay()));
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const edit = (change: Partial<EquipmentDraft>) => {
    setProblem(null);
    setDraft((current) => ({ ...current, ...change }));
  };

  const choosePhoto = async (from: "camera" | "library") => {
    setProblem(null);
    try {
      const picked = await pickPhotos(from);
      if (picked.problem) return setProblem(picked.problem);
      if (picked.photos[0]) setPhoto(picked.photos[0]);
    } catch {
      setProblem(from === "camera" ? "The camera couldn't be opened. Try again, or choose a photo you already took." : "Your photos couldn't be opened. Try again.");
    }
  };

  const save = async () => {
    if (busy) return;
    const wrong = equipmentDraftProblem(draft);
    if (wrong) return setProblem(wrong);
    setBusy("save");
    setProblem(null);
    try {
      const image = photo ? await preparePhoto(photo) : null;
      setSaved(await addEquipmentCost(equipmentInput(projectId, draft, localDay(), image)));
      success();
      toast.show({ message: "Equipment cost saved", symbol: "checkmark" });
      setAdding(false);
      setDraft(emptyEquipmentDraft(localDay()));
      setPhoto(null);
    } catch (error) {
      setProblem(decisionFailure(error, "The equipment cost wasn't saved. Check your connection and try again."));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string) => {
    if (busy) return;
    setBusy(id);
    setProblem(null);
    try {
      setSaved(await removeEquipmentCost({ id, today: localDay() }));
      toast.show({ message: "Equipment cost removed", symbol: "checkmark" });
      setRemoving(null);
    } catch (error) {
      setProblem(decisionFailure(error, "The cost wasn't removed. Check your connection and try again."));
    } finally {
      setBusy(null);
    }
  };

  const open = async (id: string) => {
    if (busy) return;
    setBusy(`open:${id}`);
    setProblem(null);
    try {
      const link = await getEquipmentCostDocument({ id });
      await WebBrowser.openBrowserAsync(link.url);
    } catch (error) {
      setProblem(decisionFailure(error, "The attached invoice couldn't be opened. Check your connection and try again."));
    } finally {
      setBusy(null);
    }
  };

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
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}
      >
        <View className="gap-item">
          <ScreenTitle {...(data ? { eyebrow: data.project.name } : {})}>Equipment cost</ScreenTitle>
          {load.state === "loading" && !data ? <ListSkeleton label="Loading the equipment costs" /> : null}
          {load.state === "failed" && !data ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        </View>
        {data ? (
          <View className="gap-item pt-item">
            <View className="gap-stack rounded-card bg-card p-inset">
              <Text className="font-mono text-[28px] leading-[34px]" style={mono}>
                {exactMoney(data.total)}
              </Text>
              <Text className="text-muted-foreground">{data.summary}</Text>
              {data.onRent > 0 ? <Text className="font-body-semibold">{`${data.onRent} on rent now`}</Text> : null}
            </View>
            <View className="gap-inline">
              <Text variant="caption">{data.note}</Text>
              <Text variant="caption">{data.avoid}</Text>
            </View>
            {!data.canAdd ? <Text className="text-muted-foreground">Your company hasn't joined this project, so it can't log equipment costs here.</Text> : null}

            {data.canAdd && !adding ? (
              <Button variant="accent" onPress={() => { setProblem(null); setAdding(true); }}>
                Add equipment cost
              </Button>
            ) : null}
            {adding ? (
              <View className="gap-item rounded-card bg-card p-inset">
                <Text className="font-body-semibold">New equipment cost</Text>
                <View className="gap-inline">
                  <Text variant="caption" className="font-body-semibold">Rental company</Text>
                  <Input value={draft.vendor} onChangeText={(vendor) => edit({ vendor })} maxLength={200} accessibilityLabel="Rental company" />
                </View>
                <View className="gap-inline">
                  <Text variant="caption" className="font-body-semibold">Equipment</Text>
                  <Input value={draft.description} onChangeText={(description) => edit({ description })} maxLength={500} placeholder="Such as 19 ft scissor lift" accessibilityLabel="Equipment" />
                </View>
                <View className="gap-inline">
                  <Text variant="caption" className="font-body-semibold">Amount ($)</Text>
                  <Input value={draft.amount} onChangeText={(amount) => edit({ amount })} keyboardType="decimal-pad" accessibilityLabel="Amount ($)" />
                </View>
                <View className="gap-inline">
                  <Text variant="caption" className="font-body-semibold">Invoice number (optional)</Text>
                  <Input value={draft.invoiceNumber} onChangeText={(invoiceNumber) => edit({ invoiceNumber })} maxLength={100} accessibilityLabel="Invoice number (optional)" />
                </View>
                <DateField label="Invoice date" value={dayDate(draft.entryDate)} onChange={(date) => edit({ entryDate: isoDay(date) })} />
                <OptionalDay label="On-rent" value={draft.rentalStart} start={draft.entryDate} onChange={(rentalStart) => edit(rentalStart ? { rentalStart } : { rentalStart: null, rentalEnd: null })} />
                {draft.rentalStart ? <OptionalDay label="Off-rent" value={draft.rentalEnd} start={draft.rentalStart} onChange={(rentalEnd) => edit({ rentalEnd })} /> : null}
                {photo ? (
                  <View className="flex-row items-center gap-item">
                    <Text className="flex-1">A photo of the invoice is attached.</Text>
                    <Button variant="ghost" onPress={() => setPhoto(null)}>
                      Remove photo
                    </Button>
                  </View>
                ) : photosAvailable ? (
                  <View className="flex-row flex-wrap gap-stack">
                    <Button variant="tinted" className="min-w-[45%] flex-1" onPress={() => void choosePhoto("camera")}>
                      Photograph invoice
                    </Button>
                    <Button variant="tinted" className="min-w-[45%] flex-1" onPress={() => void choosePhoto("library")}>
                      Choose a photo
                    </Button>
                  </View>
                ) : (
                  <Text variant="caption">Attaching a photo of the invoice needs the latest version of the app.</Text>
                )}
                {problem ? (
                  <Text accessibilityRole="alert" className="text-destructive">
                    {problem}
                  </Text>
                ) : null}
                <View className="flex-row gap-stack">
                  <Button variant="tinted" className="flex-1" disabled={busy === "save"} onPress={() => { setAdding(false); setProblem(null); }}>
                    Cancel
                  </Button>
                  <Button variant="accent" className="flex-1" disabled={!!busy} accessibilityState={{ disabled: !!busy, busy: busy === "save" }} onPress={() => void save()}>
                    Save cost
                  </Button>
                </View>
              </View>
            ) : null}
            {!adding && problem ? (
              <Text accessibilityRole="alert" className="text-destructive">
                {problem}
              </Text>
            ) : null}
            {busy ? <Text variant="caption">{busy === "save" ? "Saving…" : busy.startsWith("open:") ? "Opening the invoice…" : "Removing…"}</Text> : null}

            {data.entries.map((entry) => (
              <View key={entry.id} className="gap-stack rounded-card bg-card p-inset">
                <View className="flex-row items-start gap-item">
                  <Text className="flex-1 font-body-semibold">{entry.description}</Text>
                  <Text className="font-mono" style={mono}>
                    {exactMoney(entry.amount)}
                  </Text>
                </View>
                {entry.details ? <Text variant="caption">{entry.details}</Text> : null}
                {entry.rental ? <Text variant="caption">{entry.onRent ? `${entry.rental} · on rent now` : entry.rental}</Text> : null}
                {removing === entry.id ? (
                  <View className="gap-stack">
                    <Text>Remove this equipment cost? It comes off your project cost.</Text>
                    <View className="flex-row gap-stack">
                      <Button variant="tinted" className="flex-1" onPress={() => setRemoving(null)}>
                        Keep it
                      </Button>
                      <Button className="flex-1" disabled={!!busy} accessibilityState={{ disabled: !!busy, busy: busy === entry.id }} onPress={() => void remove(entry.id)}>
                        Remove cost
                      </Button>
                    </View>
                  </View>
                ) : (
                  <View className="flex-row flex-wrap gap-stack">
                    {entry.hasDocument ? (
                      <Button variant="tinted" className="min-w-[45%] flex-1" disabled={!!busy} accessibilityState={{ disabled: !!busy, busy: busy === `open:${entry.id}` }} onPress={() => void open(entry.id)}>
                        Open invoice
                      </Button>
                    ) : null}
                    <Button variant="ghost" className="min-w-[45%] flex-1" onPress={() => { setProblem(null); setRemoving(entry.id); }}>
                      Remove
                    </Button>
                  </View>
                )}
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
