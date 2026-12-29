import { Stack, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { Choice } from "@/components/choice";
import { Toggle } from "@/components/native";
import { ActionBar, Group, OptionCard, StepIntro } from "@/components/order-create-parts";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { createProposal, getProposalForm, updateProposal, writeProposalSummary } from "@/lib/api.gen";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { decisionFailure } from "@/lib/order-failure";
import { formatMoney } from "@/lib/order-review";
import {
  type Milestone,
  type ProposalDraft,
  chooseRecipient,
  chosenOrders,
  draftFromForm,
  draftProblem,
  isScope,
  markProposalsStale,
  milestoneAmount,
  proposalValues,
  quoteTotals,
  scopeOf,
  scopeWarning,
  toggleOrder,
} from "@/lib/proposals";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

const mono = { fontVariant: ["tabular-nums" as const] };

function Field({
  label,
  value,
  onChange,
  placeholder,
  lines,
  ...input
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  lines?: number;
  keyboardType?: "default" | "decimal-pad" | "number-pad" | "email-address" | "phone-pad";
  autoCapitalize?: "none" | "sentences" | "words";
}) {
  return (
    <View className="gap-inline">
      <Text variant="caption" className="font-body-medium">
        {label}
      </Text>
      <Input
        className="bg-card"
        style={lines ? { minHeight: lines * 24 + 20, textAlignVertical: "top" } : undefined}
        multiline={!!lines}
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
        {...(placeholder ? { placeholder } : {})}
        {...input}
      />
    </View>
  );
}

/** The website's quote builder: bundled work orders, who it is for, cover details, payment schedule, terms and totals. */
export function ProposalEditScreen({ projectId, proposalId }: { projectId: string; proposalId?: string }) {
  const colors = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const fetcher = useCallback(() => getProposalForm({ id: projectId, ...(proposalId ? { proposalId } : {}) }), [projectId, proposalId]);
  const { load, refresh } = useLoad(fetcher, "Couldn't load the quote. Check your connection.", "This quote isn't available to your account.");
  const form = load.state === "ready" ? load.data : null;

  const [typed, setTyped] = useState<ProposalDraft | null>(null);
  const draft = typed ?? (form ? draftFromForm(form) : null);
  const [saving, setSaving] = useState(false);
  const [writing, setWriting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const edit = (change: Partial<ProposalDraft> | ((current: ProposalDraft) => ProposalDraft)) => {
    if (!form) return;
    setProblem(null);
    setTyped((current) => {
      const base = current ?? draftFromForm(form);
      return typeof change === "function" ? change(base) : { ...base, ...change };
    });
  };
  const editMilestone = (index: number, change: Partial<Milestone>) =>
    edit((current) => ({ ...current, milestones: current.milestones.map((entry, at) => (at === index ? { ...entry, ...change } : entry)) }));

  const save = async () => {
    if (!form || !draft || saving) return;
    const wrong = draftProblem(form, draft);
    if (wrong) return setProblem(wrong);
    setSaving(true);
    setProblem(null);
    try {
      const values = proposalValues(form, draft);
      const saved = proposalId ? await updateProposal({ id: proposalId, ...values }) : await createProposal({ id: projectId, ...values });
      markProposalsStale();
      success();
      toast.show({ message: proposalId ? "Quote updated" : `${saved.number} created`, symbol: "checkmark" });
      router.back();
    } catch (error) {
      setProblem(decisionFailure(error, "The quote wasn't saved. Check your connection and try again."));
      setSaving(false);
    }
  };

  const summarize = async () => {
    if (!form || !draft || writing) return;
    const orders = chosenOrders(form, draft);
    if (orders.length === 0) return setProblem("Add at least one work order to the proposal.");
    setWriting(true);
    setProblem(null);
    try {
      const written = await writeProposalSummary({ id: projectId, orderIds: orders.map((order) => order.id), scopeType: scopeOf(form, draft) });
      edit({ intro: written.summary });
      toast.show({ message: "Summary written. Review and edit it before saving.", symbol: "sparkles" });
    } catch (error) {
      setProblem(decisionFailure(error, "Could not write the summary. Try again in a moment."));
    } finally {
      setWriting(false);
    }
  };

  const usable = !!form && !!draft && !form.blocked;
  const totals = form && draft ? quoteTotals(form, draft) : null;
  const warning = form && draft ? scopeWarning(form, draft) : null;
  const scope = form && draft ? scopeOf(form, draft) : null;
  const picked = form && draft ? chosenOrders(form, draft) : [];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "",
          headerBackTitle: "Quotes",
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
        <StepIntro
          {...(form ? { eyebrow: form.project.name } : {})}
          title={proposalId ? `Edit quote${form?.number ? ` ${form.number}` : ""}` : "New quote"}
          {...(form && draft ? { detail: picked.length === 1 ? "1 work order bundled" : `${picked.length} work orders bundled` } : {})}
        />
        {load.state === "loading" ? <ListSkeleton label="Loading the quote" /> : null}
        {load.state === "failed" ? <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} /> : null}
        {form?.blocked ? <Text className="pt-group">{form.blocked}</Text> : null}
        {usable && form && draft && totals ? (
          <View>
            <Group title="Prepared by">
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">{form.issuer.name}</Text>
                {form.issuer.address ? <Text variant="caption">{form.issuer.address}</Text> : null}
                {form.issuer.phone ? <Text variant="caption">{form.issuer.phone}</Text> : null}
              </View>
            </Group>

            <Group title="Included work orders" note="Tick the work orders this quote bundles. They are listed in the order you tick them.">
              {form.orders.length === 0 ? <Text className="text-muted-foreground">This project has no work orders to bundle yet.</Text> : null}
              {form.orders.map((order) => (
                <View key={order.id} className="gap-inline">
                  <OptionCard
                    many
                    title={`${order.number} · ${order.title}`}
                    detail={[formatMoney(order.amount), order.location, order.inQuote ? `Already in ${order.inQuote}` : null].filter(Boolean).join(" · ")}
                    selected={draft.orderIds.includes(order.id)}
                    onPress={() => {
                      tick();
                      edit((current) => toggleOrder(current, order.id));
                    }}
                  />
                  {draft.orderIds.includes(order.id) && !(order.amount > 0) ? (
                    <Text className="text-[15px] leading-[20px] text-destructive">No price on this work order yet — add pricing on its page or remove it before sending.</Text>
                  ) : null}
                </View>
              ))}
            </Group>

            <Group title="Prepared for">
              {form.recipients.length > 1 ? (
                <View accessibilityRole="radiogroup" accessibilityLabel="Paying company" className="gap-stack">
                  {form.recipients.map((company) => (
                    <OptionCard key={company.id} title={company.name} selected={draft.recipientId === company.id} onPress={() => edit((current) => chooseRecipient(form, current, company.id))} />
                  ))}
                </View>
              ) : null}
              {form.ownerNote ? <Text className="text-muted-foreground">{form.ownerNote}</Text> : null}
              <Field label="Client name" value={draft.clientName} onChange={(clientName) => edit({ clientName })} placeholder="Sarah Whitman" autoCapitalize="words" />
              <Field label="Company (optional)" value={draft.clientCompany} onChange={(clientCompany) => edit({ clientCompany })} placeholder="Whitman Holdings LLC" autoCapitalize="words" />
              <Field label="Email" value={draft.clientEmail} onChange={(clientEmail) => edit({ clientEmail })} placeholder="sarah@example.com" keyboardType="email-address" autoCapitalize="none" />
              <Field label="Phone" value={draft.clientPhone} onChange={(clientPhone) => edit({ clientPhone })} placeholder="(303) 555-0142" keyboardType="phone-pad" />
              <Field label="Billing address" value={draft.clientAddress} onChange={(clientAddress) => edit({ clientAddress })} placeholder="1420 Grant St, Denver, CO 80203" />
              <Field label="Job site address (if different)" value={draft.siteAddress} onChange={(siteAddress) => edit({ siteAddress })} placeholder="Leave blank to use the project address" />
            </Group>

            <Group title="Cover details">
              <Field label="Quote title" value={draft.title} onChange={(title) => edit({ title })} placeholder="Kitchen & bath additional work" />
              <Text variant="caption" className="font-body-medium">
                What this proposal includes
              </Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="What this proposal includes" className="gap-stack">
                {form.scopeOptions.map((option) => (
                  <Choice
                    key={option.value}
                    label={option.label}
                    selected={scope === option.value}
                    onPress={() => {
                      if (isScope(option.value)) edit({ scopeType: option.value });
                    }}
                  />
                ))}
              </View>
              {warning ? <Text className="text-[15px] leading-[20px] text-destructive">{warning}</Text> : null}
              <Toggle
                label="Show work order numbers on the proposal"
                detail="When off, items are listed as Item 1, Item 2…"
                value={draft.showNumbers}
                onChange={(showNumbers) => edit({ showNumbers })}
              />
              <Field label="Intro paragraph" value={draft.intro} onChange={(intro) => edit({ intro })} placeholder="Summarize the package for the client in one or two sentences." lines={4} />
              {writing ? (
                <View accessibilityLabel="Writing the summary" className="min-h-[44px] items-center justify-center">
                  <ActivityIndicator color={colors.mutedForeground} />
                </View>
              ) : (
                <Button variant="tinted" onPress={() => void summarize()}>
                  Write summary with AI
                </Button>
              )}
              <View className="flex-row gap-stack">
                <View className="flex-1">
                  <Field label="Valid (days)" value={draft.validityDays} onChange={(validityDays) => edit({ validityDays })} keyboardType="number-pad" />
                </View>
                <View className="flex-1">
                  <Field label="Markup %" value={draft.markup} onChange={(markup) => edit({ markup })} placeholder="0" keyboardType="decimal-pad" />
                </View>
                <View className="flex-1">
                  <Field label="Tax %" value={draft.tax} onChange={(tax) => edit({ tax })} placeholder="0" keyboardType="decimal-pad" />
                </View>
              </View>
              <Field label="Payment terms summary" value={draft.paymentTerms} onChange={(paymentTerms) => edit({ paymentTerms })} placeholder="50% on acceptance, balance on completion" />
            </Group>

            <Group title="Payment schedule" note="Optional. A percent is a share of the total quote.">
              {draft.milestones.map((milestone, index) => (
                <View key={index} className="gap-stack rounded-card bg-card p-inset">
                  <Field label={`Payment ${index + 1}`} value={milestone.label} onChange={(label) => editMilestone(index, { label })} placeholder="Deposit" />
                  <Field label="When it is due" value={milestone.due} onChange={(due) => editMilestone(index, { due })} placeholder="On acceptance" />
                  <View accessibilityRole="radiogroup" accessibilityLabel={`Payment ${index + 1} is a`} className="flex-row gap-stack">
                    <Choice label="Percent" selected={milestone.basis === "percent"} onPress={() => editMilestone(index, { basis: "percent" })} />
                    <Choice label="Amount" selected={milestone.basis === "amount"} onPress={() => editMilestone(index, { basis: "amount" })} />
                  </View>
                  <Field
                    label={milestone.basis === "percent" ? "Percent of the quote" : "Amount"}
                    value={milestone.value}
                    onChange={(value) => editMilestone(index, { value })}
                    placeholder={milestone.basis === "percent" ? "50" : "1000.00"}
                    keyboardType="decimal-pad"
                  />
                  <Text variant="caption" style={mono}>
                    {formatMoney(milestoneAmount(milestone, totals.total))}
                  </Text>
                  <Button
                    variant="ghost"
                    accessibilityLabel={`Remove payment ${index + 1}`}
                    onPress={() => edit((current) => ({ ...current, milestones: current.milestones.filter((_, at) => at !== index) }))}
                  >
                    Remove payment
                  </Button>
                </View>
              ))}
              <Button variant="tinted" onPress={() => edit((current) => ({ ...current, milestones: [...current.milestones, { label: "", due: "", basis: "percent", value: "" }] }))}>
                Add a payment
              </Button>
            </Group>

            <Group title="Scope clarifications & terms">
              <Field label="Inclusions / clarifications" value={draft.scopeNotes} onChange={(scopeNotes) => edit({ scopeNotes })} placeholder="One item per line, e.g. Includes dust containment and daily cleanup." lines={3} />
              <Field label="Exclusions" value={draft.exclusions} onChange={(exclusions) => edit({ exclusions })} placeholder="One item per line, e.g. Excludes asbestos abatement, permit fees, finish painting." lines={3} />
              <Field label="General terms" value={draft.termsText} onChange={(termsText) => edit({ termsText })} placeholder="Contract terms printed on the quote." lines={5} />
              {draft.termsText.trim() ? null : (
                <Button variant="tinted" onPress={() => edit({ termsText: form.standardTerms })}>
                  Insert standard terms
                </Button>
              )}
              <Field label="Deposit / retainage note" value={draft.depositNote} onChange={(depositNote) => edit({ depositNote })} placeholder="Deposit due before mobilization; 10% retainage released at final walkthrough." />
            </Group>

            <View className="mt-group gap-inline rounded-card bg-brand p-inset">
              <View className="flex-row justify-between">
                <Text className="text-brand-foreground/60">Subtotal</Text>
                <Text className="font-mono text-brand-foreground" style={mono}>
                  {formatMoney(totals.subtotal)}
                </Text>
              </View>
              {totals.markupPercent > 0 ? (
                <View className="flex-row justify-between">
                  <Text className="text-brand-foreground/60">{`Markup (${totals.markupPercent}%)`}</Text>
                  <Text className="font-mono text-brand-foreground" style={mono}>
                    {formatMoney(totals.markup)}
                  </Text>
                </View>
              ) : null}
              {totals.taxPercent > 0 ? (
                <View className="flex-row justify-between">
                  <Text className="text-brand-foreground/60">{`Tax (${totals.taxPercent}%)`}</Text>
                  <Text className="font-mono text-brand-foreground" style={mono}>
                    {formatMoney(totals.tax)}
                  </Text>
                </View>
              ) : null}
              <Text className="pt-stack font-body-semibold text-[13px] uppercase leading-[18px] tracking-wide text-accent">Total quote</Text>
              <Text className="font-mono text-[34px] leading-[42px] text-brand-foreground" style={mono} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(totals.total)}
              </Text>
            </View>
          </View>
        ) : null}
      </ScrollView>
      {usable ? (
        <ActionBar problem={problem} saving={saving}>
          <Button variant="ghost" className="min-w-[96px]" onPress={() => router.back()}>
            Cancel
          </Button>
          <Button variant="accent" className="flex-1" onPress={() => void save()}>
            {proposalId ? "Save quote" : "Create quote"}
          </Button>
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
