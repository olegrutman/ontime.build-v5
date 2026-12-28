import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionBar, Group, OptionCard, ProviderChoice, StepIntro } from "@/components/order-create-parts";
import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { createDescribedOrder, getOrderBuilder, getOrderDraft, startOrderDraft } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { type DocumentKind, type DraftLine, type Pricing, type Provider, canExtract, describeError, isDocument, isPricing, isProvider, packageTitle } from "@/lib/order-create";
import { decisionFailure } from "@/lib/order-failure";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const POLL_MS = 1500;
const GIVE_UP_MS = 90_000;

/** The website's Describe the work: say what changed, let the AI split it into scope items, fix them up, create a draft. */
export function OrderDescribeScreen({ projectId }: { projectId: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const scroll = useRef<ScrollViewInstance>(null);
  const fetcher = useCallback(() => getOrderBuilder({ id: projectId }), [projectId]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load this project. Check your connection.", "This project isn't available to your account.");
  const builder = load.state === "ready" ? load.data : null;

  const [text, setText] = useState("");
  const [draftId, setDraftId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [lines, setLines] = useState<DraftLine[] | null>(null);
  const [title, setTitle] = useState("");
  const [documentPick, setDocumentPick] = useState<DocumentKind | null>(null);
  const [pricing, setPricing] = useState<Pricing>("fixed");
  const [recipientPick, setRecipientPick] = useState<string | null>(null);
  const [materialsPick, setMaterialsPick] = useState<Provider | null>(null);
  const [equipmentPick, setEquipmentPick] = useState<Provider | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const documents = builder?.describe.documents ?? [];
  const suggested = documents.find((entry) => entry.suggested)?.value ?? documents[0]?.value ?? "CO";
  const document: DocumentKind = documentPick ?? (isDocument(suggested) ? suggested : "CO");
  const recipientId = recipientPick ?? builder?.recipientId ?? null;
  const contractProvider: Provider = builder && isProvider(builder.describe.providedBy) ? builder.describe.providedBy : "subcontractor";
  const materialsBy = materialsPick ?? contractProvider;
  const equipmentBy = equipmentPick ?? contractProvider;

  // Watch the draft until the description has been read, has failed, or has taken too long.
  useEffect(() => {
    if (!draftId || !reading) return;
    let stopped = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      try {
        const draft = await getOrderDraft({ id: draftId });
        if (stopped) return;
        if (draft.status === "ready") {
          setReading(false);
          if (draft.lines.length === 0) {
            setProblem("No scope detected. Try adding more detail about what changed.");
            return;
          }
          setLines(draft.lines);
          setTitle(draft.title || packageTitle(draft.lines));
          scroll.current?.scrollTo({ y: 0, animated: false });
          return;
        }
        if (draft.status === "failed" || draft.status === "used") {
          setReading(false);
          setProblem("The description couldn't be read. Try again, or use the step-by-step builder.");
          return;
        }
      } catch {
        // A dropped check is retried until the time runs out.
      }
      if (stopped) return;
      if (Date.now() - started > GIVE_UP_MS) {
        setReading(false);
        setProblem("Reading the description is taking too long. Try again in a moment.");
        return;
      }
      timer = setTimeout(() => void check(), POLL_MS);
    };
    timer = setTimeout(() => void check(), POLL_MS);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [draftId, reading]);

  const extract = async () => {
    if (!canExtract(text) || reading) return;
    setProblem(null);
    setLines(null);
    setReading(true);
    try {
      const started = await startOrderDraft({ id: projectId, text: text.trim() });
      setDraftId(started.draftId);
    } catch (error) {
      setReading(false);
      setProblem(decisionFailure(error, "The description couldn't be sent. Check your connection and try again."));
    }
  };

  const editLine = (index: number, patch: Partial<DraftLine>) => {
    setProblem(null);
    setLines((current) => (current ? current.map((line) => (line.index === index ? { ...line, ...patch } : line)) : current));
  };

  const create = async () => {
    if (!builder || !lines || !draftId || saving) return;
    const wrong = describeError(lines, recipientId);
    if (wrong || !recipientId) {
      setProblem(wrong);
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const order = await createDescribedOrder({
        id: draftId,
        title: title.trim().slice(0, 100),
        document,
        pricing,
        recipientId,
        ...(builder.describe.askProviders ? { materialsBy, equipmentBy } : {}),
        lines: lines.map((line) => ({ index: line.index, title: line.title.trim(), details: line.details })),
      });
      success();
      toast.show({ message: `Draft ${order.document} created`, symbol: "checkmark" });
      router.dismissTo({ pathname: "/orders/[projectId]", params: { projectId } });
      router.push({ pathname: "/order/[id]", params: { id: order.id } });
    } catch (error) {
      setProblem(decisionFailure(error, "Nothing was saved. Check your connection and try again."));
      setSaving(false);
    }
  };

  const usable = !!builder && builder.canCreate;
  const workOrder = document === "WO";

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
          {load.state === "loading" ? <ListSkeleton label="Loading" /> : null}
          {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          {builder && !builder.canCreate ? <Text>{builder.blocked ?? "Your account can't create orders on this project."}</Text> : null}

          {usable && builder && !lines ? (
            <View>
              <StepIntro
                eyebrow={builder.project.name}
                title={workOrder ? "What are we working on?" : "What changed?"}
                detail={workOrder ? "Describe the work and we'll turn it into a trackable work order." : "Type it out or paste an RFI, and we'll turn it into a clean, trackable change order."}
              />
              {documents.length > 1 ? (
                <View accessibilityRole="radiogroup" accessibilityLabel="Create as" className="flex-row gap-stack pt-group">
                  {documents.map((entry) => (
                    <View key={entry.value} className="flex-1">
                      <OptionCard
                        title={entry.name}
                        selected={document === entry.value}
                        disabled={reading}
                        onPress={() => {
                          const value = entry.value;
                          if (isDocument(value)) setDocumentPick(value);
                        }}
                      />
                    </View>
                  ))}
                </View>
              ) : null}
              <View className="pt-item">
                <Input
                  className="min-h-[176px] bg-card"
                  multiline
                  textAlignVertical="top"
                  editable={!reading}
                  value={text}
                  onChangeText={(value) => {
                    setText(value);
                    setProblem(null);
                  }}
                  placeholder="Describe what changed…"
                  accessibilityLabel="Describe the work"
                  maxLength={8000}
                />
                <Text variant="caption" className="pt-stack">
                  To speak it, tap the microphone on your keyboard.
                </Text>
              </View>
              {reading ? (
                <View accessibilityLabel="Reading your description" accessibilityLiveRegion="polite" className="gap-item pt-group">
                  <Text className="text-muted-foreground">Reading your description and splitting it into scope items…</Text>
                  <View className="h-[72px] rounded-card bg-muted" />
                  <View className="h-[72px] rounded-card bg-muted" />
                </View>
              ) : null}
              {!reading && text.length === 0 ? (
                <Group title="Try an example">
                  {builder.describe.examples.map((example) => (
                    <Pressable
                      key={example}
                      accessibilityRole="button"
                      accessibilityLabel={`Use the example: ${example}`}
                      onPress={() => setText(example)}
                      className="min-h-[44px] justify-center rounded-card bg-card px-inset py-item active:bg-secondary"
                    >
                      <Text className="text-[15px] leading-[20px] text-muted-foreground">{example}</Text>
                    </Pressable>
                  ))}
                </Group>
              ) : null}
            </View>
          ) : null}

          {usable && builder && lines ? (
            <View>
              <StepIntro eyebrow="We heard" title={`${lines.length} scope ${lines.length === 1 ? "item" : "items"} extracted`} />
              <Group title="Order title" note="Suggested from the whole request. Edit it so it describes the full package.">
                <Input className="bg-card" value={title} onChangeText={setTitle} maxLength={100} placeholder={packageTitle(lines)} accessibilityLabel="Order title" />
              </Group>

              {documents.length > 1 ? (
                <Group title="Create as">
                  {documents.map((entry) => (
                    <OptionCard
                      key={entry.value}
                      title={entry.name}
                      detail={entry.detail}
                      tag={entry.suggested ? "Suggested" : null}
                      selected={document === entry.value}
                      onPress={() => {
                        const value = entry.value;
                        if (isDocument(value)) setDocumentPick(value);
                      }}
                    />
                  ))}
                </Group>
              ) : null}

              <Group title="Goes to">
                {builder.recipients.length === 0 ? (
                  <Text className="text-muted-foreground">No company is set to receive this yet. Ask your project admin to confirm who hired you on this project.</Text>
                ) : null}
                {builder.recipients.map((company) => (
                  <OptionCard key={company.id} title={company.name} selected={recipientId === company.id} onPress={() => setRecipientPick(company.id)} />
                ))}
              </Group>

              {!workOrder ? (
                <Group title="Pricing model" note="Not sure? You can change the pricing type later from the order.">
                  {builder.pricing.map((option) => (
                    <OptionCard
                      key={option.type}
                      title={option.name}
                      detail={option.detail}
                      selected={pricing === option.type}
                      onPress={() => {
                        const type = option.type;
                        if (isPricing(type)) setPricing(type);
                      }}
                    />
                  ))}
                  {pricing === "fixed" ? (
                    <View className="pt-stack">
                      <Text className="font-body-semibold text-[15px] leading-[20px]">{builder.fixedNote.title}</Text>
                      <Text variant="caption">{builder.fixedNote.detail}</Text>
                    </View>
                  ) : null}
                </Group>
              ) : null}

              {builder.describe.askProviders ? (
                <Group title="Who provides what" note="Pre-filled from the project contract. Change it only if this order is different.">
                  <ProviderChoice builder={builder} label="Materials" value={materialsBy} onChange={setMaterialsPick} />
                  <ProviderChoice builder={builder} label="Equipment" value={equipmentBy} onChange={setEquipmentPick} />
                </Group>
              ) : null}

              <Group title="Scope items">
                {lines.map((line, position) => (
                  <View key={line.index} className="gap-stack rounded-card bg-card p-inset">
                    <Input
                      value={line.title}
                      onChangeText={(value) => editLine(line.index, { title: value })}
                      maxLength={200}
                      accessibilityLabel={`Scope item ${position + 1} title`}
                      className="font-body-semibold"
                    />
                    <Input
                      multiline
                      textAlignVertical="top"
                      value={line.details}
                      onChangeText={(value) => editLine(line.index, { details: value })}
                      maxLength={2000}
                      accessibilityLabel={`Scope item ${position + 1} details`}
                      className="min-h-[72px] text-[15px]"
                    />
                    <View className="flex-row flex-wrap items-center gap-stack">
                      {line.location ? <Pill>{line.location}</Pill> : null}
                      {line.amount ? <Pill>{line.amount}</Pill> : null}
                      <View className="flex-1" />
                      <Button
                        variant="ghost"
                        accessibilityLabel={`Remove scope item ${position + 1}`}
                        onPress={() => {
                          setProblem(null);
                          setLines((current) => (current ? current.filter((entry) => entry.index !== line.index) : current));
                        }}
                      >
                        Remove
                      </Button>
                    </View>
                  </View>
                ))}
                {lines.length === 0 ? <Text className="text-muted-foreground">Every item was removed. Describe the work again to start over.</Text> : null}
              </Group>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {usable && builder ? (
        lines ? (
          <ActionBar problem={problem} saving={saving}>
            <Button
              variant="ghost"
              className="min-w-[96px]"
              onPress={() => {
                setProblem(null);
                setLines(null);
                setDraftId(null);
              }}
            >
              Re-describe
            </Button>
            <Button variant="accent" className="flex-1" onPress={() => void create()}>
              {`Create draft ${document}`}
            </Button>
          </ActionBar>
        ) : (
          <ActionBar problem={problem} saving={reading}>
            <Button
              variant="accent"
              className={canExtract(text) ? "flex-1" : "flex-1 opacity-50"}
              disabled={!canExtract(text)}
              accessibilityState={{ disabled: !canExtract(text) }}
              onPress={() => void extract()}
            >
              Extract scope
            </Button>
          </ActionBar>
        )
      ) : null}
    </KeyboardAvoidingView>
  );
}
