import { Image } from "expo-image";
import { Stack, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionBar } from "@/components/order-create-parts";
import { Field } from "@/components/order-pricing";
import { Pill } from "@/components/pill";
import { QuantityFields } from "@/components/po-builder-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { VoiceNotePlayer, VoiceNoteRecorder } from "@/components/voice-note";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  addFieldReportItem,
  addFieldReportPhoto,
  confirmFieldReportDelivery,
  convertFieldReportItem,
  decideFieldReportItem,
  deleteFieldReportDraft,
  getFieldReport,
  removeFieldReportItem,
  removeFieldReportPhoto,
  saveFieldReportText,
  sortFieldReport,
  submitFieldReport,
  updateFieldReportMaterial,
} from "@/lib/api.gen";
import { convertQuestion, emptyItemDraft, type FieldItem, type FieldPhoto, type FieldReport, holdProblem, type ItemDraft, itemDraftInput, itemDraftProblem, itemTone, materialEdit, materialSession, materialSessionKey, materialUpdateInput, needsProduct, photoBatchResult, photoProgress, receiptAction, receiptAmount, receiptText, reportDay, reportTone, restorable } from "@/lib/field-reports";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { localDay } from "@/lib/invoice-review";
import { photosAvailable, pickPhotos, preparePhoto } from "@/lib/photos";
import { symbolProps } from "@/lib/symbols";
import { closeSession, openSession } from "@/lib/po-builder";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";
import { cn } from "@/lib/utils";

const mono = { fontVariant: ["tabular-nums" as const] };
const FAILED = "It didn't save. Check your connection and try again.";

type MaterialEdit = NonNullable<ReturnType<typeof materialEdit>>;

/** The navy header the website's report opens with: day and number, who reports to whom, status and the four figures. */
function Header({ report }: { report: FieldReport }) {
  return (
    <View className="mx-margin rounded-card bg-brand p-inset">
      <Text className="font-mono text-[13px] leading-[18px] text-brand-foreground/60" style={mono}>
        {`${reportDay(report.date, true)} · ${report.number}`}
      </Text>
      <Text accessibilityRole="header" className="mt-inline font-heading-heavy text-[34px] uppercase leading-[42px] text-brand-foreground">
        Field Report
      </Text>
      <Text className="text-[15px] leading-[20px] text-brand-foreground/70">{`${report.crew} → ${report.reviewer}`}</Text>
      <View className="mt-stack flex-row">
        <Pill tone={reportTone(report.status)}>{report.status}</Pill>
      </View>
      <View className="mt-item flex-row flex-wrap gap-y-stack">
        {report.stats.map((stat) => (
          <View key={stat.label} accessible accessibilityLabel={`${stat.value} ${stat.label}`} className="w-1/2 flex-row items-baseline gap-inline">
            <Text className="font-mono text-[17px] leading-[22px] text-brand-foreground" style={mono}>
              {stat.value}
            </Text>
            <Text className="flex-1 text-[13px] leading-[18px] text-brand-foreground/60">{stat.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** One field item: its kind and status, what was reported, where and how much, and the steps this company may take on it. */
function ItemRow({
  item,
  draft,
  busy,
  holding,
  reason,
  problem,
  onReason,
  onRelease,
  onHold,
  onConfirmHold,
  onCancelHold,
  onRemove,
  onOpenOrder,
  editing,
  onEdit,
  onEditChange,
  onSaveEdit,
  onCancelEdit,
  onChoose,
  converting,
  onConvert,
  onConfirmConvert,
  onCancelConvert,
  receiving,
  onReceive,
  onReceiveChange,
  onSaveReceive,
  onCancelReceive,
}: {
  item: FieldItem;
  draft: boolean;
  busy: boolean;
  holding: boolean;
  reason: string;
  problem: string | null;
  onReason: (text: string) => void;
  onRelease: () => void;
  onHold: () => void;
  onConfirmHold: () => void;
  onCancelHold: () => void;
  onRemove: () => void;
  onOpenOrder: () => void;
  /** The request's quantity while it is being changed. */
  editing: MaterialEdit | null;
  onEdit: () => void;
  onEditChange: (next: MaterialEdit) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  /** Opens the catalog to pick this item's exact product; absent when the project has no catalog. */
  onChoose: (() => void) | undefined;
  /** The person was asked whether to turn this item into a draft order. */
  converting: boolean;
  onConvert: () => void;
  onConfirmConvert: () => void;
  onCancelConvert: () => void;
  /** The amount that arrived on site while it is being typed. */
  receiving: string | null;
  onReceive: () => void;
  onReceiveChange: (text: string) => void;
  onSaveReceive: () => void;
  onCancelReceive: () => void;
}) {
  const colors = useThemeColors();
  return (
    <View className="mx-margin gap-stack rounded-card bg-card p-inset">
      <View className="flex-row flex-wrap items-center gap-inline">
        <Text variant="caption" className="flex-1 font-body-semibold uppercase tracking-wide">
          {item.kindLabel}
        </Text>
        <Pill tone={itemTone(item.status)}>{item.statusLabel}</Pill>
      </View>
      <Text>{item.description}</Text>
      {item.product ? (
        <Text className="font-mono text-[13px] leading-[18px] text-muted-foreground" style={mono}>
          {item.product}
        </Text>
      ) : null}
      {item.meta ? <Text variant="caption">{item.meta}</Text> : null}
      {item.holdReason ? <Text className="text-[15px] leading-[20px] text-destructive">{`Held: ${item.holdReason}`}</Text> : null}
      {item.materialOrder ? <Text variant="caption">{`${item.materialOrder.status} · ${item.materialOrder.supplier}`}</Text> : null}
      {item.receipt && receiptText(item.receipt) ? <Text className="font-body-semibold text-[15px] leading-[20px]">{receiptText(item.receipt)}</Text> : null}
      {draft && needsProduct(item) ? (
        <Text variant="caption">{onChoose ? "Choose the exact product and quantity so this can be ordered." : "No material catalog is available for this project, so this stays a written request."}</Text>
      ) : null}
      {problem ? (
        <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
          {problem}
        </Text>
      ) : null}
      {busy ? (
        <View accessibilityLabel="Saving" className="min-h-[44px] items-center justify-center">
          <ActivityIndicator color={colors.mutedForeground} />
        </View>
      ) : holding ? (
        <View className="gap-stack">
          <Input
            accessibilityLabel="Why are you holding this?"
            placeholder="Why are you holding this?"
            value={reason}
            onChangeText={onReason}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={onConfirmHold}
          />
          <View className="flex-row gap-stack">
            <Button variant="ghost" className="min-w-[96px]" onPress={onCancelHold}>
              Cancel
            </Button>
            <Button variant="default" className="flex-1" onPress={onConfirmHold}>
              Hold item
            </Button>
          </View>
        </View>
      ) : item.canDecide ? (
        <View className="flex-row gap-stack">
          <Button variant="accent" className="flex-1" accessibilityLabel={`Release to project: ${item.description}`} onPress={onRelease}>
            Release to project
          </Button>
          <Button variant="tinted" className="min-w-[96px]" accessibilityLabel={`Hold: ${item.description}`} onPress={onHold}>
            Hold
          </Button>
        </View>
      ) : editing ? (
        <View className="gap-item">
          <QuantityFields product={editing.product} quantity={editing.quantity} canSwitch={false} onChange={(quantity) => onEditChange({ ...editing, quantity })} />
          <Field label="Where is it needed? (optional)" placeholder="For example: front elevation" value={editing.location} onChangeText={(location) => onEditChange({ ...editing, location })} maxLength={120} />
          <View className="flex-row gap-stack">
            <Button variant="ghost" className="min-w-[96px]" onPress={onCancelEdit}>
              Cancel
            </Button>
            <Button variant="accent" className="flex-1" onPress={onSaveEdit}>
              Update request
            </Button>
          </View>
        </View>
      ) : item.canRemove ? (
        <View className="flex-row flex-wrap gap-stack">
          {item.request ? (
            <Button variant="tinted" accessibilityLabel={`Edit request: ${item.description}`} onPress={onEdit}>
              Edit request
            </Button>
          ) : null}
          {needsProduct(item) && onChoose ? (
            <Button variant="tinted" accessibilityLabel={`Choose product: ${item.description}`} onPress={onChoose}>
              Choose product
            </Button>
          ) : null}
          <Button variant="ghost" accessibilityLabel={`Remove: ${item.description}`} onPress={onRemove}>
            Remove
          </Button>
        </View>
      ) : item.orderId || item.purchaseOrderId ? (
        <View className="flex-row">
          <Button variant="tinted" onPress={onOpenOrder}>
            {item.orderId ? "Open work order" : "Open material order"}
          </Button>
        </View>
      ) : null}
      {busy || holding ? null : receiving !== null && item.receipt ? (
        <View className="gap-stack">
          <Input
            accessibilityLabel="Quantity received"
            placeholder={`How many ${item.receipt.unit} arrived on site?`}
            value={receiving}
            onChangeText={onReceiveChange}
            keyboardType="numbers-and-punctuation"
            autoFocus
            returnKeyType="done"
            onSubmitEditing={onSaveReceive}
          />
          <Text variant="caption">{`${item.receipt.unit} arrived on site`}</Text>
          <View className="flex-row gap-stack">
            <Button variant="ghost" className="min-w-[96px]" onPress={onCancelReceive}>
              Cancel
            </Button>
            <Button variant="accent" className="flex-1" onPress={onSaveReceive}>
              Save
            </Button>
          </View>
        </View>
      ) : item.receipt?.canConfirm ? (
        <View className="flex-row">
          <Button variant="tinted" accessibilityLabel={`${receiptAction(item.receipt)}: ${item.description}`} onPress={onReceive}>
            {receiptAction(item.receipt)}
          </Button>
        </View>
      ) : null}
      {busy || holding || !item.convert ? null : converting ? (
        <View className="gap-stack">
          <Text variant="caption">{convertQuestion(item.convert.kind)}</Text>
          <View className="flex-row gap-stack">
            <Button variant="ghost" className="min-w-[96px]" onPress={onCancelConvert}>
              Cancel
            </Button>
            <Button variant="accent" className="flex-1" onPress={onConfirmConvert}>
              {item.convert.label}
            </Button>
          </View>
        </View>
      ) : (
        <View className="flex-row">
          <Button variant="tinted" accessibilityLabel={`${item.convert.label}: ${item.description}`} onPress={onConvert}>
            {item.convert.label}
          </Button>
        </View>
      )}
    </View>
  );
}

/** One Field Report as on the website: a crew's own draft to write and submit, or a submitted report to review and read. */
export function FieldReportScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const fetcher = useCallback(() => getFieldReport({ id }), [id]);
  const { load, refreshing, refresh, setData } = useLoad(fetcher, "Couldn't load this Field Report. Check your connection.", "This Field Report isn't available to your account.");
  const report = load.state === "ready" ? load.data : null;
  const draft = report?.draft ?? null;

  // What the person is typing stays theirs; the server's copy fills it only when the report first arrives.
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (draft && text === null) setText(draft.text);
  }, [draft, text]);
  const typed = text ?? draft?.text ?? "";
  const [entry, setEntry] = useState<ItemDraft>(emptyItemDraft());
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [holding, setHolding] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [itemProblem, setItemProblem] = useState<{ id: string; text: string } | null>(null);
  const [working, setWorking] = useState<"sort" | "add" | "submit" | "delete" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [entryProblem, setEntryProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"submit" | "delete" | null>(null);
  const [photoWork, setPhotoWork] = useState<{ done: number; total: number } | null>(null);
  const [photoProblem, setPhotoProblem] = useState<string | null>(null);
  const [removingPhoto, setRemovingPhoto] = useState<string | null>(null);
  const [busyPhoto, setBusyPhoto] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  // Which of the big capture buttons is open below them: the voice recorder or the written note.
  const [tool, setTool] = useState<"voice" | "note" | null>(null);
  const [noteVersion, setNoteVersion] = useState(0);
  const [edit, setEdit] = useState<({ id: string } & MaterialEdit) | null>(null);
  const [converting, setConverting] = useState<string | null>(null);
  const [receiving, setReceiving] = useState<{ id: string; text: string } | null>(null);
  const catalogs = draft?.catalogs ?? [];
  useEffect(() => () => closeSession(materialSessionKey(id)), [id]);
  useEffect(() => setEntryProblem(null), [entry]);
  useEffect(() => setProblem(null), [typed]);

  const show = (next: FieldReport) => setData(() => next);

  const saveText = async () => {
    if (!draft || typed === draft.text) return;
    try {
      show(await saveFieldReportText({ id, text: typed }));
    } catch {
      // Kept on screen; Sort and Submit send the text again.
    }
  };

  /** Opens the catalog to pick an exact product, as a new request or in place of a written one. */
  const chooseMaterials = (replaceItemId: string | null) => {
    if (!report || catalogs.length === 0) return;
    void saveText();
    openSession(materialSessionKey(id), materialSession(report, catalogs, replaceItemId));
    router.push({ pathname: "/purchase-order-catalog/[key]", params: { key: materialSessionKey(id) } });
  };

  const saveEdit = async (item: FieldItem) => {
    if (busyItem || !edit || edit.id !== item.id) return;
    setBusyItem(item.id);
    setItemProblem(null);
    try {
      show(await updateFieldReportMaterial({ id: item.id, ...materialUpdateInput(edit.product.engineered, edit.quantity, edit.location) }));
      setEdit(null);
      success();
      toast.show({ message: "Material request updated", symbol: "checkmark" });
    } catch (error) {
      setItemProblem({ id: item.id, text: decisionFailure(error, FAILED) });
    } finally {
      setBusyItem(null);
    }
  };

  const sort = async () => {
    if (working) return;
    if (voiceBusy) return setProblem("Finish the voice note first.");
    if (!typed.trim() && !draft?.hasVoiceNote) return setProblem("Type an update or record a voice note first.");
    setWorking("sort");
    setProblem(null);
    try {
      const sorted = await sortFieldReport({ id, text: typed });
      show(sorted.report);
      if (sorted.added > 0) {
        success();
        toast.show({ message: sorted.message, symbol: "checkmark" });
      } else setProblem(sorted.message);
    } catch (error) {
      setProblem(decisionFailure(error, "The update couldn't be sorted right now. Try again, or add items by hand."));
    } finally {
      setWorking(null);
    }
  };

  const add = async (values: ItemDraft, restored = false) => {
    if (working) return;
    const missing = itemDraftProblem(values);
    if (missing) return setEntryProblem(missing);
    setWorking("add");
    try {
      show(await addFieldReportItem({ id, ...itemDraftInput(values) }));
      if (!restored) {
        setEntry(emptyItemDraft(values.kind));
        success();
        toast.show({ message: "Item added", symbol: "checkmark" });
      }
    } catch (error) {
      setEntryProblem(decisionFailure(error, FAILED));
    } finally {
      setWorking(null);
    }
  };

  const remove = async (item: FieldItem) => {
    if (busyItem) return;
    setBusyItem(item.id);
    setItemProblem(null);
    try {
      show(await removeFieldReportItem({ id: item.id }));
      const back = draft ? restorable(item, draft.kinds) : null;
      toast.show({ message: "Item removed", symbol: "trash", ...(back ? { action: { label: "Undo", onPress: () => void add(back, true) } } : {}) });
    } catch (error) {
      setItemProblem({ id: item.id, text: decisionFailure(error, "It wasn't removed. Check your connection and try again.") });
    } finally {
      setBusyItem(null);
    }
  };

  const addPhotos = async (from: "camera" | "library") => {
    if (photoWork || busyPhoto) return;
    setPhotoProblem(null);
    setRemovingPhoto(null);
    let picked;
    try {
      picked = await pickPhotos(from);
    } catch {
      return setPhotoProblem(from === "camera" ? "The camera couldn't be opened. Try again, or choose photos you already took." : "Your photos couldn't be opened. Try again.");
    }
    if (picked.problem) return setPhotoProblem(picked.problem);
    if (picked.photos.length === 0) return;
    let added = 0;
    let lastError: unknown = null;
    for (const [index, photo] of picked.photos.entries()) {
      setPhotoWork({ done: index, total: picked.photos.length });
      try {
        show(await addFieldReportPhoto({ id, image: await preparePhoto(photo), type: "image/jpeg" }));
        added += 1;
      } catch (error) {
        lastError = error;
      }
    }
    setPhotoWork(null);
    const result = photoBatchResult(added, picked.photos.length - added);
    if (result.toast) {
      success();
      toast.show({ message: result.toast, symbol: "checkmark" });
    }
    if (result.problem) setPhotoProblem(picked.photos.length === 1 ? decisionFailure(lastError, result.problem) : result.problem);
  };

  const removePhoto = async (photo: FieldPhoto) => {
    if (busyPhoto || photoWork) return;
    setBusyPhoto(true);
    setPhotoProblem(null);
    try {
      show(await removeFieldReportPhoto({ id: photo.id }));
      setRemovingPhoto(null);
      toast.show({ message: "Photo removed", symbol: "trash" });
    } catch (error) {
      setPhotoProblem(decisionFailure(error, "The photo wasn't removed. Check your connection and try again."));
    } finally {
      setBusyPhoto(false);
    }
  };

  const decide = async (item: FieldItem, decision: "release" | "hold") => {
    if (busyItem) return;
    if (decision === "hold") {
      const missing = holdProblem(reason);
      if (missing) return setItemProblem({ id: item.id, text: missing });
    }
    setBusyItem(item.id);
    setItemProblem(null);
    try {
      show(await decideFieldReportItem({ id: item.id, decision, ...(decision === "hold" ? { reason: reason.trim() } : {}) }));
      success();
      toast.show({ message: decision === "release" ? "Released to the project" : "Item held", symbol: "checkmark" });
      setHolding(null);
      setReason("");
    } catch (error) {
      setItemProblem({ id: item.id, text: `${decisionFailure(error, FAILED)} It is still awaiting review.` });
    } finally {
      setBusyItem(null);
    }
  };

  const convert = async (item: FieldItem) => {
    if (busyItem || !item.convert) return;
    setBusyItem(item.id);
    setItemProblem(null);
    try {
      const made = await convertFieldReportItem({ id: item.id });
      show(made.report);
      setConverting(null);
      success();
      toast.show({ message: made.message, symbol: "checkmark" });
      if (made.orderId) router.push({ pathname: "/order/[id]", params: { id: made.orderId } });
      else if (made.purchaseOrderId) router.push({ pathname: "/purchase-order/[id]", params: { id: made.purchaseOrderId } });
    } catch (error) {
      setItemProblem({ id: item.id, text: decisionFailure(error, "The order wasn't created. Check your connection and try again.") });
    } finally {
      setBusyItem(null);
    }
  };

  const saveReceipt = async (item: FieldItem) => {
    if (busyItem || receiving?.id !== item.id) return;
    const quantity = receiptAmount(receiving.text);
    if (quantity === null) return setItemProblem({ id: item.id, text: "Enter how many arrived." });
    setBusyItem(item.id);
    setItemProblem(null);
    try {
      show(await confirmFieldReportDelivery({ id: item.id, quantity }));
      setReceiving(null);
      success();
      toast.show({ message: "Delivery recorded", symbol: "checkmark" });
    } catch (error) {
      setItemProblem({ id: item.id, text: decisionFailure(error, "The delivery wasn't recorded. Check your connection and try again.") });
    } finally {
      setBusyItem(null);
    }
  };

  const submit = async () => {
    if (working) return;
    setWorking("submit");
    setProblem(null);
    try {
      show(await submitFieldReport({ id, text: typed }));
      setConfirming(null);
      success();
      toast.show({ message: "Report submitted for review", symbol: "checkmark" });
    } catch (error) {
      setProblem(decisionFailure(error, "The report wasn't submitted. Check your connection and try again."));
    } finally {
      setWorking(null);
    }
  };

  const deleteDraft = async () => {
    if (working) return;
    setWorking("delete");
    setProblem(null);
    try {
      await deleteFieldReportDraft({ id });
      toast.show({ message: "Draft deleted", symbol: "trash" });
      if (router.canGoBack()) router.back();
      else router.replace("/");
    } catch (error) {
      setProblem(decisionFailure(error, "The draft wasn't deleted. Check your connection and try again."));
      setWorking(null);
    }
  };

  const sections = !report
    ? []
    : draft
      ? [{ key: "draft", title: `What happened · ${report.items.length}`, description: "", data: report.items }]
      : report.lanes.map((lane) => ({ key: lane.key, title: `${lane.title} · ${lane.items.length}`, description: lane.description, data: lane.items }));

  const photosBlock = report ? (
              <View className="gap-stack">
                <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                  {`Photos · ${report.photos.length}`}
                </Text>
                {report.photos.length > 0 ? (
                  <View className="flex-row flex-wrap gap-stack">
                    {report.photos.map((photo, index) => (
                      <View key={photo.id} className="w-[31%] gap-inline">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={photo.caption ?? `Field photo ${index + 1} of ${report.photos.length}`}
                          accessibilityHint="Opens the photo full size"
                          onPress={() => void WebBrowser.openBrowserAsync(photo.url)}
                          className={cn("aspect-square w-full overflow-hidden rounded-control bg-muted active:opacity-80", removingPhoto === photo.id ? "border-2 border-destructive" : "")}
                        >
                          <Image source={{ uri: photo.url }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} />
                        </Pressable>
                        {photo.canRemove ? (
                          <Button
                            variant="ghost"
                            className="px-0"
                            accessibilityLabel={`Remove field photo ${index + 1} of ${report.photos.length}`}
                            onPress={() => {
                              setPhotoProblem(null);
                              setRemovingPhoto(photo.id);
                            }}
                          >
                            Remove
                          </Button>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text className="text-muted-foreground">{draft ? "No photos yet." : "No photos attached."}</Text>
                )}
                {draft && removingPhoto && report.photos.some((photo) => photo.id === removingPhoto) ? (
                  <View className="gap-stack rounded-card bg-card p-inset">
                    <Text className="font-body-semibold">Remove this photo from the report?</Text>
                    <Text className="text-[15px] leading-[20px] text-muted-foreground">It can't be put back; you would have to add it again.</Text>
                    {busyPhoto ? (
                      <View accessibilityLabel="Removing the photo" className="min-h-[44px] items-center justify-center">
                        <ActivityIndicator color={colors.mutedForeground} />
                      </View>
                    ) : (
                      <View className="flex-row items-center gap-stack">
                        <Button variant="ghost" className="min-w-[96px]" onPress={() => setRemovingPhoto(null)}>
                          Keep photo
                        </Button>
                        <Button
                          variant="default"
                          className="flex-1"
                          onPress={() => {
                            const photo = report.photos.find((entry) => entry.id === removingPhoto);
                            if (photo) void removePhoto(photo);
                          }}
                        >
                          Remove photo
                        </Button>
                      </View>
                    )}
                  </View>
                ) : null}
                {photoProblem ? (
                  <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                    {photoProblem}
                  </Text>
                ) : null}
                {draft && photoWork ? (
                  <View accessibilityLabel={photoProgress(photoWork.done, photoWork.total)} className="min-h-[44px] flex-row items-center justify-center gap-stack">
                    <ActivityIndicator color={colors.mutedForeground} />
                    <Text className="text-muted-foreground">{photoProgress(photoWork.done, photoWork.total)}</Text>
                  </View>
                ) : draft && photosAvailable ? (
                  <Button variant="tinted" onPress={() => void addPhotos("library")}>
                    Choose photos from the library
                  </Button>
                ) : draft ? (
                  <View className="gap-inline">
                    <Button variant="tinted" disabled accessibilityState={{ disabled: true }} className="opacity-50">
                      Take photo
                    </Button>
                    <Text variant="caption">Photos need the latest version of the app. Update Ontime.Build, or add photos on the website.</Text>
                  </View>
                ) : null}
              </View>
  ) : null;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: false }} />
      <SectionList
        className="flex-1 bg-background"
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />}
        contentContainerStyle={[readable, { paddingTop: insets.top + space.stack, paddingBottom: (draft ? 0 : insets.bottom) + space.group }]}
        ItemSeparatorComponent={() => <View className="h-[12px]" />}
        ListHeaderComponent={
          <View className="gap-item">
            <View className="px-margin">
              {load.state === "loading" ? <ListSkeleton label="Loading this Field Report" /> : null}
              {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
            </View>
            <View className="flex-row items-center justify-between gap-item px-margin">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                hitSlop={8}
                onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
                className="min-h-[44px] flex-1 flex-row items-center gap-inline active:opacity-60"
              >
                <SymbolView {...symbolProps("chevron.left")} size={22} tintColor={colors.mutedForeground} style={{ width: 22, height: 22 }} />
                <Text numberOfLines={1} className="flex-1 font-body-semibold text-[15px] leading-[20px] text-muted-foreground">
                  {report?.projectName ?? "Back"}
                </Text>
              </Pressable>
              {report && draft ? <Pill tone="amber">Draft</Pill> : null}
            </View>
            {report && !draft ? <Header report={report} /> : null}
            {report && draft ? (
              <View className="px-margin">
                <Text accessibilityRole="header" className="font-heading text-[32px] uppercase leading-[34px]">
                  {report.date === localDay() ? "Today's report" : "Field Report"}
                </Text>
                <Text className="mt-[2px] text-[14px] leading-[19px] text-muted-foreground">{`${reportDay(report.date, true)} · ${report.crew}`}</Text>
              </View>
            ) : null}
            {report && draft ? (
              <View className="flex-row gap-[10px] px-margin">
                {(
                  [
                    { key: "photo", label: "Photo", sf: "camera", android: "photo_camera" },
                    { key: "voice", label: "Voice", sf: "mic", android: "mic" },
                    { key: "note", label: "Note", sf: "square.and.pencil", android: "edit_note" },
                  ] as const
                ).map((capture) => {
                  const main = capture.key === "photo";
                  const on = tool === capture.key;
                  return (
                    <Pressable
                      key={capture.key}
                      accessibilityRole="button"
                      accessibilityLabel={main ? "Take photo" : capture.key === "voice" ? "Voice note" : "Write a note"}
                      accessibilityState={main ? undefined : { expanded: on }}
                      onPress={() => {
                        if (main) return photosAvailable ? void addPhotos("camera") : setPhotoProblem("Photos need the latest version of the app. Update Ontime.Build, or add photos on the website.");
                        setTool(on && !(capture.key === "voice" && voiceBusy) ? null : capture.key);
                      }}
                      className={cn(
                        "min-h-[92px] flex-1 items-center justify-center gap-stack rounded-card px-stack py-inset active:opacity-80",
                        main ? "bg-accent" : on ? "border-2 border-accent bg-card" : "bg-card",
                      )}
                    >
                      <SymbolView
                        {...symbolProps(capture.sf, { android: capture.android })}
                        size={30}
                        tintColor={main ? colors.accentForeground : colors.foreground}
                        style={{ width: 30, height: 30 }}
                      />
                      <Text className={cn("font-body-semibold text-[15px] leading-[20px]", main ? "text-accent-foreground" : "text-foreground")}>{capture.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {report && draft ? (
              <View className="gap-item px-margin">
                {tool === "note" ? (
                <>
                <Text className="text-[15px] leading-[20px] text-muted-foreground">
                  {`Tell ${report.reviewer} what happened today. Only they see this until they release each item. Don't include prices.`}
                </Text>
                <Input
                  className="min-h-[112px] bg-card"
                  style={{ textAlignVertical: "top" }}
                  multiline
                  accessibilityLabel="Today's update"
                  placeholder="What got done, what you need, what's stopping you…"
                  value={typed}
                  onChangeText={setText}
                  onBlur={() => void saveText()}
                  editable={working !== "sort"}
                />
                </>
                ) : null}
                {tool || draft.hasVoiceNote || typed.trim() ? (
                <>
                {working === "sort" ? (
                  <View accessibilityLabel="Sorting your update into items" className="min-h-[44px] flex-row items-center justify-center gap-stack">
                    <ActivityIndicator color={colors.mutedForeground} />
                    <Text className="text-muted-foreground">Sorting your update into items…</Text>
                  </View>
                ) : (
                  <Button variant="tinted" onPress={() => void sort()}>
                    Sort into items
                  </Button>
                )}
                <Text variant="caption">Sort into items reads what you typed and your voice note, and adds items below.</Text>
                </>
                ) : null}
                <View className={tool === "voice" || voiceBusy ? "gap-item" : "hidden"}>
                <VoiceNoteRecorder
                  reportId={id}
                  hasNote={draft.hasVoiceNote}
                  onSaved={(next) => {
                    show(next);
                    setNoteVersion((version) => version + 1);
                  }}
                  onBusy={setVoiceBusy}
                />
                {draft.hasVoiceNote && !voiceBusy ? (
                  <View className="gap-inline">
                    <Text variant="caption">Voice note attached. It is sent with the report.</Text>
                    <VoiceNotePlayer key={noteVersion} reportId={id} />
                  </View>
                ) : null}
                {draft.transcript ? <Text variant="caption">{`Voice note text: ${draft.transcript}`}</Text> : null}
                </View>
                {photosBlock}
                {tool === "note" ? (
                <View className="gap-stack rounded-card bg-card p-inset">
                  <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                    Add another update
                  </Text>
                  <View accessibilityRole="radiogroup" accessibilityLabel="Kind of update" className="flex-row flex-wrap gap-stack">
                    {draft.kinds.map((kind) => {
                      const selected = kind.key === entry.kind;
                      return (
                        <Pressable
                          key={kind.key}
                          accessibilityRole="radio"
                          accessibilityState={{ selected, checked: selected }}
                          aria-checked={selected}
                          accessibilityLabel={kind.label}
                          onPress={() => setEntry({ ...entry, kind: kind.key })}
                          className={cn("min-h-[44px] min-w-[45%] flex-1 items-center justify-center rounded-control px-3", selected ? "bg-primary active:bg-primary/90" : "bg-secondary active:bg-muted")}
                        >
                          <Text className={cn("text-center font-body-semibold text-[15px] leading-[20px]", selected ? "text-primary-foreground" : "text-foreground")}>{kind.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Input accessibilityLabel="Describe it" placeholder="Describe it" value={entry.description} onChangeText={(description) => setEntry({ ...entry, description })} />
                  <Input accessibilityLabel="Where, optional" placeholder="Where (optional)" value={entry.location} onChangeText={(location) => setEntry({ ...entry, location })} />
                  <View className="flex-row gap-stack">
                    <Input
                      className="flex-1"
                      style={{ minWidth: 0 }}
                      accessibilityLabel={entry.kind === "hours" ? "Hours" : "Quantity, optional"}
                      placeholder={entry.kind === "hours" ? "Hours" : "Qty (optional)"}
                      keyboardType="decimal-pad"
                      value={entry.quantity}
                      onChangeText={(quantity) => setEntry({ ...entry, quantity })}
                    />
                    <Input
                      className="flex-1"
                      style={{ minWidth: 0 }}
                      accessibilityLabel="Unit, optional"
                      placeholder="Unit (optional)"
                      autoCapitalize="none"
                      value={entry.unit}
                      onChangeText={(unit) => setEntry({ ...entry, unit })}
                    />
                  </View>
                  {entryProblem ? (
                    <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                      {entryProblem}
                    </Text>
                  ) : null}
                  {working === "add" ? (
                    <View accessibilityLabel="Adding the item" className="min-h-[44px] items-center justify-center">
                      <ActivityIndicator color={colors.mutedForeground} />
                    </View>
                  ) : (
                    <Button variant="tinted" onPress={() => void add(entry)}>
                      Add item
                    </Button>
                  )}
                </View>
                ) : null}
                {tool === "note" && draft.catalogs ? (
                  <View className="gap-stack rounded-card bg-card p-inset">
                    <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                      Material needed
                    </Text>
                    {catalogs.length > 0 ? (
                      <>
                        <Text className="text-[15px] leading-[20px] text-muted-foreground">
                          {`Pick the exact product and quantity from the catalog. ${report.reviewer} reviews the request and sends the order. Prices are not shown or saved.`}
                        </Text>
                        <Button variant="tinted" onPress={() => chooseMaterials(null)}>
                          Choose materials
                        </Button>
                      </>
                    ) : (
                      <Text className="text-[15px] leading-[20px] text-muted-foreground">No material catalog is available for this project.</Text>
                    )}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View className={draft ? "px-margin pb-[10px] pt-margin" : "px-margin pb-stack pt-group"}>
            <Text className={draft ? "font-body-semibold text-[12px] uppercase leading-[16px] tracking-wider text-muted-foreground" : "font-heading text-[22px] leading-[28px]"}>{section.title}</Text>
            {section.description ? <Text variant="caption">{section.description}</Text> : null}
          </View>
        )}
        renderSectionFooter={({ section }) =>
          section.data.length === 0 ? (
            <Text className="px-margin text-muted-foreground">{draft ? "Your draft items will appear here." : "No items here."}</Text>
          ) : null
        }
        renderItem={({ item }) => (
          <ItemRow
            item={item}
            draft={!!draft}
            busy={busyItem === item.id}
            holding={holding === item.id}
            reason={reason}
            problem={itemProblem?.id === item.id ? itemProblem.text : null}
            onReason={(next) => {
              setReason(next);
              setItemProblem(null);
            }}
            onRelease={() => void decide(item, "release")}
            onHold={() => {
              setHolding(item.id);
              setReason("");
              setItemProblem(null);
            }}
            onConfirmHold={() => void decide(item, "hold")}
            onCancelHold={() => {
              setHolding(null);
              setReason("");
              setItemProblem(null);
            }}
            onRemove={() => void remove(item)}
            editing={edit?.id === item.id ? edit : null}
            onEdit={() => {
              const next = materialEdit(item);
              if (next) setEdit({ id: item.id, ...next });
              setItemProblem(null);
            }}
            onEditChange={(next) => setEdit({ id: item.id, ...next })}
            onSaveEdit={() => void saveEdit(item)}
            onCancelEdit={() => setEdit(null)}
            onChoose={catalogs.length > 0 ? () => chooseMaterials(item.id) : undefined}
            converting={converting === item.id}
            onConvert={() => {
              setConverting(item.id);
              setItemProblem(null);
            }}
            onConfirmConvert={() => void convert(item)}
            onCancelConvert={() => setConverting(null)}
            receiving={receiving?.id === item.id ? receiving.text : null}
            onReceive={() => {
              setReceiving({ id: item.id, text: item.receipt?.suggested != null ? String(item.receipt.suggested) : "" });
              setItemProblem(null);
            }}
            onReceiveChange={(next) => {
              setReceiving({ id: item.id, text: next });
              setItemProblem(null);
            }}
            onSaveReceive={() => void saveReceipt(item)}
            onCancelReceive={() => setReceiving(null)}
            onOpenOrder={() => {
              if (item.orderId) router.push({ pathname: "/order/[id]", params: { id: item.orderId } });
              else if (item.purchaseOrderId) router.push({ pathname: "/purchase-order/[id]", params: { id: item.purchaseOrderId } });
            }}
          />
        )}
        ListFooterComponent={
          report ? (
            <View className="gap-item px-margin pt-group">
              {report.source ? (
                <View className="gap-inline rounded-card bg-card p-inset">
                  <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                    Original update
                  </Text>
                  {report.source.text ? <Text>{report.source.text}</Text> : null}
                  {report.source.transcript ? <Text variant="caption">{`Voice note text: ${report.source.transcript}`}</Text> : null}
                  {report.source.hasVoiceNote ? <VoiceNotePlayer reportId={id} /> : null}
                </View>
              ) : null}
              {draft ? null : photosBlock}
              {!draft ? (
                <View className="gap-inline rounded-card bg-card p-inset">
                  <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                    Released to project
                  </Text>
                  <Text className="font-mono text-[22px] leading-[28px]" style={mono}>
                    {`${report.summary.released} / ${report.summary.total}`}
                  </Text>
                  <Text variant="caption">{`Reported by ${report.crew} · Reviewed by ${report.reviewer}`}</Text>
                </View>
              ) : null}
              <Text variant="caption">{report.summary.note}</Text>
              {draft ? (
                <Button variant="ghost" onPress={() => setConfirming("delete")}>
                  Delete draft
                </Button>
              ) : null}
              <Button variant="ghost" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(report.url)}>
                Open on the website
              </Button>
            </View>
          ) : undefined
        }
      />
      {report && draft ? (
        <ActionBar problem={problem} saving={working === "submit" || working === "delete"}>
          {confirming ? (
            <View className="flex-1 gap-stack">
              <Text className="font-body-semibold">{confirming === "submit" ? `Submit this report to ${report.reviewer}?` : "Delete this draft?"}</Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">
                {confirming === "submit"
                  ? "After submitting, the report can't be changed. Nothing is shared with the project until the reviewer releases it."
                  : "This permanently removes the draft, its items, photos and voice note. This cannot be undone. Submitted reports are not affected."}
              </Text>
              <View className="flex-row items-center gap-stack">
                <Button variant="ghost" className="min-w-[96px]" onPress={() => setConfirming(null)}>
                  {confirming === "submit" ? "Cancel" : "Keep draft"}
                </Button>
                <Button variant={confirming === "submit" ? "accent" : "default"} className="flex-1" onPress={() => void (confirming === "submit" ? submit() : deleteDraft())}>
                  {confirming === "submit" ? "Submit for review" : "Delete draft"}
                </Button>
              </View>
            </View>
          ) : (
            <>
              <Button
                variant="accent"
                className="min-h-[54px] flex-1 rounded-[14px]"
                onPress={() => {
                  if (voiceBusy) return setProblem("Finish the voice note first.");
                  if (draft.submitBlocker) return setProblem(draft.submitBlocker);
                  setProblem(null);
                  setConfirming("submit");
                }}
              >
                Submit report
              </Button>
            </>
          )}
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
