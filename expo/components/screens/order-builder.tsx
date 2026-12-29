import { Stack, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, type ScrollViewInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Toggle } from "@/components/native";
import { ActionBar, Group, OptionCard, ProviderChoice, StepBar, StepIntro } from "@/components/order-create-parts";
import { Pill } from "@/components/pill";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { addOrderItems, createOrder, getOrderBuilder } from "@/lib/api.gen";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import {
  type Builder,
  type BuilderChoices,
  LAST_STEP,
  STEPS,
  addItemsInput,
  addOwnWork,
  approvalChain,
  chooseLocation,
  chooseSystem,
  clearSituation,
  documentName,
  findCause,
  findSystem,
  fixWork,
  isPricing,
  openSituation,
  orderInput,
  pickedFixes,
  providerName,
  scopeWork,
  setMany,
  setRequestCrew,
  startingChoices,
  stepError,
  systemsFor,
  toggleWork,
} from "@/lib/order-create";
import { decisionFailure } from "@/lib/order-failure";
import { keepOrder } from "@/lib/order-pricing";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type Set = (update: (choices: BuilderChoices) => BuilderChoices) => void;
type StepProps = { builder: Builder; choices: BuilderChoices; set: Set; adding?: boolean };

function WhereStep({ builder, choices, set }: StepProps) {
  return (
    <View>
      <StepIntro title="Where is the work?" detail="Pick the building position. The parts of the building offered next depend on where you're working." />
      <View className="pt-group">
        <Toggle label="Apply to several places" detail="Same work, different spots" value={choices.many} onChange={(many) => set((current) => setMany(current, many))} />
      </View>
      <View accessibilityRole={choices.many ? undefined : "radiogroup"} className="gap-stack pt-item">
        {builder.locations.map((place) => (
          <OptionCard
            key={place.id}
            title={place.label}
            detail={place.detail}
            many={choices.many}
            selected={choices.locationIds.includes(place.id)}
            onPress={() => set((current) => chooseLocation(builder, current, place.id))}
          />
        ))}
      </View>
    </View>
  );
}

function PartStep({ builder, choices, set }: StepProps) {
  const groups = systemsFor(builder, choices.locationIds);
  return (
    <View>
      <StepIntro title="What part of the building?" detail="Listed in building order. Only the parts that exist at your location are shown." />
      {groups.length === 0 ? <Text className="pt-group text-muted-foreground">Pick a location first — that controls which parts are offered here.</Text> : null}
      {groups.map((group) => (
        <Group key={group.label} title={group.label}>
          {group.systems.map((system) => (
            <OptionCard
              key={system.id}
              title={system.label}
              detail={system.trade}
              selected={choices.systemId === system.id}
              onPress={() => set((current) => chooseSystem(current, system.id))}
            />
          ))}
        </Group>
      ))}
    </View>
  );
}

function WorkStep({ builder, choices, set }: StepProps) {
  const system = findSystem(builder, choices.systemId);
  const [open, setOpen] = useState<string | null>(null);
  const [own, setOwn] = useState("");
  if (!system) {
    return (
      <View>
        <StepIntro title="What happened, and what needs to be done?" />
        <Text className="pt-group text-muted-foreground">Pick the part of the building first — that decides which situations and items are offered here.</Text>
      </View>
    );
  }
  const ownLines = choices.work.filter((item) => item.text !== undefined);
  const addOwn = () => {
    if (!own.trim()) return;
    set((current) => addOwnWork(current, own, Date.now()));
    setOwn("");
  };
  return (
    <View>
      <StepIntro
        title="What happened, and what needs to be done?"
        detail={`Start from a common situation for ${system.label}, pick single items, or write your own. You can mix all three.`}
      />
      {system.situations.length > 0 ? (
        <Group title="Common situations">
          {system.situations.map((situation) => {
            const picked = pickedFixes(choices, situation);
            const isOpen = open === situation.id;
            return (
              <View key={situation.id} className="gap-stack">
                <OptionCard
                  title={situation.name}
                  detail={picked > 0 ? `${picked} of ${situation.fixes.length} fixes selected` : `${situation.fixes.length} suggested ${situation.fixes.length === 1 ? "fix" : "fixes"}`}
                  many
                  selected={picked > 0}
                  onPress={() => {
                    setOpen(isOpen ? null : situation.id);
                    if (!isOpen) set((current) => openSituation(current, situation));
                  }}
                />
                {isOpen ? (
                  <View className="gap-stack pl-inset">
                    {situation.fixes.length === 0 ? <Text variant="caption">No suggested fixes for this situation. Pick items below.</Text> : null}
                    {situation.fixes.map((fix) => {
                      const entry = fixWork(fix, situation.name);
                      return (
                        <OptionCard
                          key={fix.id}
                          title={fix.text}
                          many
                          selected={choices.work.some((item) => item.key === entry.key)}
                          onPress={() => set((current) => toggleWork(current, entry))}
                        />
                      );
                    })}
                    {picked > 0 ? (
                      <Button variant="ghost" onPress={() => set((current) => clearSituation(current, situation))}>
                        Remove this situation
                      </Button>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </Group>
      ) : null}
      <Group title={system.situations.length > 0 ? "Or pick single items" : "Scope items"}>
        {system.scopes.map((scope) => {
          const entry = scopeWork(scope);
          return (
            <OptionCard
              key={scope.id}
              title={scope.label}
              detail={scope.detail}
              many
              selected={choices.work.some((item) => item.key === entry.key)}
              onPress={() => set((current) => toggleWork(current, entry))}
            />
          );
        })}
      </Group>
      <Group title="Something else">
        <View className="flex-row items-center gap-stack">
          <Input
            className="flex-1 bg-card"
            value={own}
            onChangeText={setOwn}
            placeholder="For example: Cut in access panel"
            accessibilityLabel="Your own scope item"
            maxLength={120}
            returnKeyType="done"
            onSubmitEditing={addOwn}
          />
          <Button variant="tinted" disabled={!own.trim()} className={own.trim() ? "" : "opacity-50"} onPress={addOwn}>
            Add item
          </Button>
        </View>
        {ownLines.map((item) => (
          <OptionCard key={item.key} title={item.label} many selected onPress={() => set((current) => toggleWork(current, item))} />
        ))}
      </Group>
      {choices.work.length > 0 ? (
        <Group title="Extra notes (optional)">
          <Input
            className="min-h-[88px] bg-card"
            multiline
            textAlignVertical="top"
            value={choices.notes}
            onChangeText={(notes) => set((current) => ({ ...current, notes }))}
            placeholder="Anything the crew needs to know — access, sequencing, finishes, conditions."
            accessibilityLabel="Extra notes"
            maxLength={2000}
          />
          <Text variant="caption">Added to every scope item in this order. Prices, materials and equipment are entered on the order after it is created.</Text>
        </Group>
      ) : null}
    </View>
  );
}

function CauseStep({ builder, choices, set }: StepProps) {
  const cause = findCause(builder, choices.causeId);
  return (
    <View>
      <StepIntro title="What caused the change?" detail={`Pick the root cause.${builder.abbrev === "WO" ? "" : " This decides whether the document is a Change Order or Work Order."}`} />
      {builder.causeGroups.map((group) => (
        <Group key={group.label} title={group.label} note={builder.abbrev === "WO" ? null : group.note}>
          {group.causes.map((entry) => (
            <OptionCard
              key={entry.id}
              title={entry.label}
              detail={entry.detail}
              tag={entry.common ? "Common" : null}
              selected={choices.causeId === entry.id}
              onPress={() => set((current) => ({ ...current, causeId: entry.id }))}
            />
          ))}
        </Group>
      ))}
      {cause ? (
        <View className="mt-group gap-stack rounded-card bg-card p-inset">
          <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
            Based on your pick, we'll set this up as
          </Text>
          <Text className="font-body-semibold">{builder.abbrev === "WO" ? "Work Order (WO)" : cause.document}</Text>
          <Text variant="caption">Billable: {cause.billable}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Chain({ builder, choices }: { builder: Builder; choices: BuilderChoices }) {
  const steps = approvalChain(builder, choices);
  return (
    <View className="mt-group gap-stack rounded-card bg-brand p-inset">
      <Text className="font-body-semibold text-[13px] uppercase leading-[18px] tracking-wide text-accent">Approval chain</Text>
      {steps.map((step, index) => (
        <View key={`${step.name}-${index}`} className="flex-row items-start gap-item">
          <Text className="w-[20px] font-mono text-[15px] leading-[20px] text-brand-foreground/60">{index + 1}</Text>
          <View className="flex-1">
            <Text className={step.you ? "font-body-semibold text-accent" : "font-body-semibold text-brand-foreground"}>{step.name}</Text>
            <Text className="text-[13px] leading-[18px] text-brand-foreground/60">{step.does}</Text>
          </View>
        </View>
      ))}
      <Text className="text-[13px] leading-[18px] text-brand-foreground/60">Then the order is contracted.</Text>
    </View>
  );
}

function PricingStep({ builder, choices, set, adding }: StepProps) {
  if (adding) {
    return (
      <View>
        <StepIntro title="What's needed?" detail="The order keeps its pricing model and who it goes to. Flag material and equipment needs for these items." />
        <Group title="Materials & equipment needs">
          <Toggle label="Materials needed?" detail="Itemized on the order" value={choices.materialsNeeded} onChange={(on) => set((current) => ({ ...current, materialsNeeded: on }))} />
          {choices.materialsNeeded ? (
            <ProviderChoice builder={builder} label="Materials procured by" value={choices.materialsBy} onChange={(by) => set((current) => ({ ...current, materialsBy: by }))} />
          ) : null}
          <Toggle label="Equipment needed?" detail="Itemized on the order" value={choices.equipmentNeeded} onChange={(on) => set((current) => ({ ...current, equipmentNeeded: on }))} />
          {choices.equipmentNeeded ? (
            <ProviderChoice builder={builder} label="Equipment procured by" value={choices.equipmentBy} onChange={(by) => set((current) => ({ ...current, equipmentBy: by }))} />
          ) : null}
        </Group>
      </View>
    );
  }
  return (
    <View>
      <StepIntro title="Who's involved and what's needed?" detail="Set the pricing model, assign teams, and flag material and equipment needs." />
      <Group title="Pricing model">
        {builder.pricing.map((option) => (
          <OptionCard
            key={option.type}
            title={option.name}
            detail={option.detail}
            tag={option.tag}
            selected={choices.pricing === option.type}
            onPress={() => {
              const type = option.type;
              if (isPricing(type)) set((current) => ({ ...current, pricing: type }));
            }}
          />
        ))}
        {choices.pricing === "fixed" ? (
          <View className="pt-stack">
            <Text className="font-body-semibold text-[15px] leading-[20px]">{builder.fixedNote.title}</Text>
            <Text variant="caption">{builder.fixedNote.detail}</Text>
          </View>
        ) : null}
      </Group>

      {builder.chooseRecipient ? (
        <Group title={`Assign to ${builder.names.subcontractor} (required)`}>
          {builder.recipients.length === 0 ? <Text className="text-muted-foreground">No subcontractors on this project.</Text> : null}
          {builder.recipients.map((company) => (
            <OptionCard
              key={company.id}
              title={company.name}
              selected={choices.recipientId === company.id}
              onPress={() => set((current) => ({ ...current, recipientId: company.id }))}
            />
          ))}
        </Group>
      ) : null}

      {builder.canRequestCrew ? (
        <Group title="Crew">
          <Toggle
            label={`Request ${builder.names.crew} hours`}
            detail={`${builder.names.crew} will log hours before pricing.`}
            value={choices.requestCrew}
            onChange={(on) => set((current) => setRequestCrew(builder, current, on))}
          />
          {choices.requestCrew && builder.crews.length === 0 ? <Text className="text-muted-foreground">No Crew company is on this project's team yet.</Text> : null}
          {choices.requestCrew && builder.crews.length > 1
            ? builder.crews.map((crew) => (
                <OptionCard key={crew.id} title={crew.name} selected={choices.crewId === crew.id} onPress={() => set((current) => ({ ...current, crewId: crew.id }))} />
              ))
            : null}
        </Group>
      ) : null}

      <Chain builder={builder} choices={choices} />

      <Group title="Materials & equipment needs">
        <Toggle label="Materials needed?" detail="Itemized after creation" value={choices.materialsNeeded} onChange={(on) => set((current) => ({ ...current, materialsNeeded: on }))} />
        {choices.materialsNeeded ? (
          <ProviderChoice builder={builder} label="Materials procured by" value={choices.materialsBy} onChange={(by) => set((current) => ({ ...current, materialsBy: by }))} />
        ) : null}
        <Toggle label="Equipment needed?" detail="Itemized after creation" value={choices.equipmentNeeded} onChange={(on) => set((current) => ({ ...current, equipmentNeeded: on }))} />
        {choices.equipmentNeeded ? (
          <ProviderChoice builder={builder} label="Equipment procured by" value={choices.equipmentBy} onChange={(by) => set((current) => ({ ...current, equipmentBy: by }))} />
        ) : null}
      </Group>
    </View>
  );
}

function ReviewStep({ builder, choices, set, adding }: StepProps) {
  const places = builder.locations.filter((place) => choices.locationIds.includes(place.id)).map((place) => place.label);
  const system = findSystem(builder, choices.systemId);
  const cause = findCause(builder, choices.causeId);
  const pricing = builder.pricing.find((option) => option.type === choices.pricing);
  const document = documentName(builder, choices);
  const facts = [
    { label: "Where", value: places.join(", ") || "—" },
    { label: "Building part", value: system?.label ?? "—" },
    { label: "Cause", value: cause?.label ?? "—" },
    ...(adding ? [] : [{ label: "Pricing", value: pricing?.name ?? "—" }]),
    ...(choices.materialsNeeded ? [{ label: "Materials", value: `${providerName(builder, choices.materialsBy)} procures` }] : []),
    ...(choices.equipmentNeeded ? [{ label: "Equipment", value: `${providerName(builder, choices.equipmentBy)} procures` }] : []),
  ];
  return (
    <View>
      {adding ? (
        <StepIntro title="Review and add." detail="These items are added to the order. Prices and hours are entered on the order afterwards." />
      ) : (
        <StepIntro title="Review and create." detail={`Here's the full ${document} before it is created as a draft.`} />
      )}
      <View className="mt-group rounded-card bg-card px-inset">
        {facts.map((fact, index) => (
          <View key={fact.label} className={index > 0 ? "border-t-hairline border-border" : ""}>
            <View className="min-h-[44px] flex-row items-start gap-item py-item">
              <Text className="w-[112px] text-muted-foreground">{fact.label}</Text>
              <Text className="flex-1 text-right font-body-semibold">{fact.value}</Text>
            </View>
          </View>
        ))}
      </View>
      <Group title={`Scope items · ${choices.work.length}`}>
        <View className="gap-stack rounded-card bg-card p-inset">
          {choices.work.map((item) => (
            <View key={item.key}>
              <Text className="font-body-semibold">{item.label}</Text>
              {item.situation ? <Text variant="caption">{item.situation}</Text> : null}
            </View>
          ))}
          {places.length > 1 ? <Text variant="caption">Each item is listed once for each of the {places.length} places.</Text> : null}
          {choices.notes.trim() ? <Text variant="caption">Notes: {choices.notes.trim()}</Text> : null}
        </View>
      </Group>
      {adding ? null : <Chain builder={builder} choices={choices} />}
      {adding ? null : (
        <Text variant="caption" className="pt-stack">
          Draft route only. Add pricing on the order, then submit through the approval chain shown above.
        </Text>
      )}
      {!adding && builder.rfis.length > 0 ? (
        <Group title="Link to RFI (optional)" note={`Linking blocks this ${builder.abbrev} until the RFI is answered.`}>
          <OptionCard title="No linked RFI" selected={!choices.rfiId} onPress={() => set((current) => ({ ...current, rfiId: null }))} />
          {builder.rfis.map((rfi) => (
            <OptionCard key={rfi.id} title={rfi.label} selected={choices.rfiId === rfi.id} onPress={() => set((current) => ({ ...current, rfiId: rfi.id }))} />
          ))}
        </Group>
      ) : null}
    </View>
  );
}

/** The website's step-by-step builder: where, building part, problem and work, cause, pricing, review, then one draft. */
export function OrderBuilderScreen({ projectId, orderId }: { projectId: string; orderId?: string }) {
  const adding = !!orderId;
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const router = useRouter();
  const toast = useToast();
  const scroll = useRef<ScrollViewInstance>(null);
  const fetcher = useCallback(() => getOrderBuilder({ id: projectId }), [projectId]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load the builder. Check your connection.", "This project isn't available to your account.");
  const builder = load.state === "ready" ? load.data : null;

  const [step, setStep] = useState(1);
  const [picked, setPicked] = useState<BuilderChoices | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const choices = picked ?? (builder ? startingChoices(builder) : null);

  const set: Set = (update) => {
    if (!builder) return;
    tick();
    setProblem(null);
    setPicked((current) => update(current ?? startingChoices(builder)));
  };
  const go = (next: number) => {
    setProblem(null);
    setStep(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const next = () => {
    if (!builder || !choices) return;
    const wrong = stepError(builder, choices, step, adding);
    if (wrong) setProblem(wrong);
    else go(step + 1);
  };
  const add = async () => {
    if (!builder || !choices || !orderId || saving) return;
    const wrong = stepError(builder, choices, LAST_STEP, true);
    const input = addItemsInput(orderId, builder, choices);
    if (wrong || !input) {
      setProblem(wrong ?? "Something is missing. Go back through the steps.");
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const saved = await addOrderItems(input);
      keepOrder(saved);
      success();
      toast.show({ message: choices.work.length === 1 ? "Item added" : "Items added", symbol: "checkmark" });
      router.back();
    } catch (error) {
      setProblem(decisionFailure(error, "Nothing was added. Check your connection and try again."));
      setSaving(false);
    }
  };
  const create = async () => {
    if (!builder || !choices || saving) return;
    const wrong = stepError(builder, choices, LAST_STEP);
    const input = orderInput(projectId, builder, choices);
    if (wrong || !input) {
      setProblem(wrong ?? "Something is missing. Go back through the steps.");
      return;
    }
    setSaving(true);
    setProblem(null);
    try {
      const order = await createOrder(input);
      success();
      toast.show({ message: `Draft ${order.document} created`, symbol: "checkmark" });
      // The draft replaces the creation screens, so Back from it returns to the project's orders.
      router.dismissTo({ pathname: "/orders/[projectId]", params: { projectId } });
      router.push({ pathname: "/order/[id]", params: { id: order.id } });
    } catch (error) {
      setProblem(decisionFailure(error, "Nothing was saved. Check your connection and try again."));
      setSaving(false);
    }
  };

  const props = builder && choices ? { builder, choices, set, adding } : null;
  // Adding to an order is decided by the order itself, not by the permission to start new ones.
  const usable = !!builder && (adding || builder.canCreate);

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
          {load.state === "loading" ? <ListSkeleton label="Loading the builder" /> : null}
          {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
          {builder && !usable ? <Text>{builder.blocked ?? "Your account can't create orders on this project."}</Text> : null}
          {usable && props ? (
            <View>
              <View className="flex-row flex-wrap items-center gap-stack pb-stack">
                <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                  {`Step ${step} of ${LAST_STEP} · ${adding && step === 5 ? "Needs" : (STEPS[step - 1] ?? "")}`}
                </Text>
                <Pill>{adding ? "Add items" : `New ${documentName(props.builder, props.choices)}`}</Pill>
              </View>
              <StepBar step={step} total={LAST_STEP} />
              <View className="pt-inset">
                {step === 1 ? <WhereStep {...props} /> : null}
                {step === 2 ? <PartStep {...props} /> : null}
                {step === 3 ? <WorkStep {...props} /> : null}
                {step === 4 ? <CauseStep {...props} /> : null}
                {step === 5 ? <PricingStep {...props} /> : null}
                {step === 6 ? <ReviewStep {...props} /> : null}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
      {usable && props ? (
        <ActionBar problem={problem} saving={saving}>
          {step > 1 ? (
            <Button variant="ghost" className="min-w-[96px]" onPress={() => go(step - 1)}>
              Back
            </Button>
          ) : null}
          {step < LAST_STEP ? (
            <Button variant="accent" className="flex-1" onPress={next}>
              Next
            </Button>
          ) : adding ? (
            <Button variant="accent" className="flex-1" onPress={() => void add()}>
              Add to order
            </Button>
          ) : (
            <Button variant="accent" className="flex-1" onPress={() => void create()}>
              {`Create draft ${props.builder.abbrev === "WO" || documentName(props.builder, props.choices) === "Work Order" ? "WO" : "CO"}`}
            </Button>
          )}
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
