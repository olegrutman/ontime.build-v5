import { Stack, useFocusEffect, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Choice } from "@/components/choice";
import { Toggle } from "@/components/native";
import { Pill } from "@/components/pill";
import { LoadFailed, RowSeparator, SectionTitle } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import {
  approveInvoice,
  confirmInvoicePaymentReceived,
  deleteInvoice,
  getInvoice,
  recordInvoicePaymentSent,
  rejectInvoice,
  removeInvoicePayment,
  reviewInvoiceLines,
  reviseInvoice,
  submitInvoice,
  voidInvoice,
  type GetInvoiceOutput,
} from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { invoicesVersion, markInvoicesStale } from "@/lib/invoice-create";
import {
  dayLabel,
  invoiceStatus,
  lineRejections,
  localDay,
  parsePaymentDate,
  PAYMENT_METHODS,
  paymentLine,
  rejectedAmount,
} from "@/lib/invoice-review";
import { readable } from "@/lib/layout";
import { invoiceTimeline, unpaidAge } from "@/lib/pipeline";
import { decisionFailure } from "@/lib/order-failure";
import { formatMoney } from "@/lib/order-review";
import { space, useThemeColors } from "@/lib/theme";
import { useLoad } from "@/lib/use-load";

type Invoice = GetInvoiceOutput;
type Step = "idle" | "approving" | "rejecting" | "lines" | "sent" | "received" | "removingSent" | "removingReceived" | "submitting" | "deleting" | "voiding";

const moneyStyle = { fontVariant: ["tabular-nums" as const] };

/** One invoice: what it bills, where its payment stands, and the buttons to approve it, reject it or record a payment. */
export function InvoiceScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const toast = useToast();
  const fetcher = useCallback(() => getInvoice({ id }), [id]);
  const { load, refreshing, refresh, setData } = useLoad(
    fetcher,
    "Couldn't load this invoice. Check your connection.",
    "This invoice isn't available to your account.",
  );
  const invoice: Invoice | null = load.state === "ready" ? load.data : null;
  const router = useRouter();
  // A draft rebuilt on the builder shows when the person comes back.
  const seen = useRef(invoicesVersion());
  useFocusEffect(
    useCallback(() => {
      if (seen.current !== invoicesVersion()) {
        seen.current = invoicesVersion();
        void refresh("pull");
      }
    }, [refresh]),
  );
  const [attachPdf, setAttachPdf] = useState(true);
  const [fullScope, setFullScope] = useState(false);

  const [step, setStep] = useState<Step>("idle");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [onToday, setOnToday] = useState(true);
  const [dateText, setDateText] = useState("");
  const [method, setMethod] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  // The reason typed for each line being rejected; a line without an entry is approved.
  const [rejected, setRejected] = useState<Record<string, string | undefined>>({});

  const show = (next: Step) => {
    setProblem(null);
    setReason("");
    if (next === "lines") setRejected({});
    if (next === "sent" || next === "received") {
      setOnToday(true);
      setDateText("");
      setNote("");
      // Confirming starts from what the paying company recorded.
      const recorded = next === "received" ? invoice?.paymentSent : null;
      setMethod(recorded?.method && (PAYMENT_METHODS as readonly string[]).includes(recorded.method) ? recorded.method : null);
      setReference(recorded?.reference ?? "");
    }
    setStep(next);
  };

  const sender = invoice?.fromCompany ?? "the sender";
  const payer = invoice?.toCompany ?? "the paying company";
  const amount = invoice ? formatMoney(invoice.total) : "";
  const paying = step === "sent" || step === "received";
  const choosingLines = step === "lines";
  const rejectedCount = invoice ? invoice.lines.filter((line) => rejected[line.id] !== undefined).length : 0;

  const run = async (action: () => Promise<Invoice>, done: string, failed: string) => {
    setSaving(true);
    setProblem(null);
    try {
      const saved = await action();
      setData(() => saved);
      markInvoicesStale();
      seen.current = invoicesVersion();
      setStep("idle");
      success();
      toast.show({ message: done, symbol: "checkmark" });
    } catch (error) {
      setProblem(decisionFailure(error, failed));
    } finally {
      setSaving(false);
    }
  };

  const confirm = () => {
    if (!invoice || saving) return;
    if (step === "approving") {
      void run(() => approveInvoice({ id: invoice.id }), "Invoice approved", "The approval didn't save. Check your connection and try again.");
      return;
    }
    if (step === "lines") {
      const { problem: missing, rejections } = lineRejections(invoice.lines.map((line) => line.id), rejected);
      if (missing) {
        setProblem(missing);
        return;
      }
      void run(
        () => reviewInvoiceLines({ id: invoice.id, rejections }),
        `Approved the rest; ${rejections.length === 1 ? "1 line" : `${rejections.length} lines`} sent back to ${sender}`,
        "Your decisions didn't save. Check your connection and try again.",
      );
      return;
    }
    if (step === "submitting") {
      void run(() => submitInvoice({ id: invoice.id, attachPdf, fullScope: attachPdf && fullScope }), `Invoice sent to ${payer}`, "The invoice wasn't sent. Check your connection and try again.");
      return;
    }
    if (step === "deleting") {
      setSaving(true);
      setProblem(null);
      deleteInvoice({ id: invoice.id })
        .then(() => {
          markInvoicesStale();
          success();
          toast.show({ message: `Invoice ${invoice.number} deleted`, symbol: "checkmark" });
          router.back();
        })
        .catch((error: unknown) => {
          setProblem(decisionFailure(error, "The invoice wasn't deleted. Check your connection and try again."));
          setSaving(false);
        });
      return;
    }
    if (step === "voiding") {
      const why = reason.trim();
      if (why.length < 3) {
        setProblem("Please provide a reason for voiding this invoice");
        return;
      }
      void run(() => voidInvoice({ id: invoice.id, reason: why }), "Invoice voided", "The invoice wasn't voided. Check your connection and try again.");
      return;
    }
    if (step === "rejecting" || step === "removingSent" || step === "removingReceived") {
      const why = reason.trim();
      if (why.length < 3) {
        setProblem(step === "rejecting" ? `Write what ${sender} needs to fix.` : "Write why this payment entry is being removed.");
        return;
      }
      if (step === "rejecting") {
        void run(() => rejectInvoice({ id: invoice.id, reason: why }), `Sent back to ${sender}`, "The invoice wasn't rejected. Check your connection and try again.");
      } else {
        void run(
          () => removeInvoicePayment({ id: invoice.id, reason: why }),
          step === "removingSent" ? "Payment sent removed" : "Payment received removed. The invoice is unpaid again.",
          "The payment entry wasn't removed. Check your connection and try again.",
        );
      }
      return;
    }
    if (paying) {
      const today = localDay();
      const date = onToday ? today : parsePaymentDate(dateText, today);
      if (!date) {
        setProblem("Enter the date as month/day/year, such as 6/18/2026. It can't be after today.");
        return;
      }
      const entry = {
        id: invoice.id,
        date,
        ...(method ? { method } : {}),
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      if (step === "sent") {
        void run(() => recordInvoicePaymentSent(entry), "Payment sent recorded", "The payment didn't save. Check your connection and try again.");
      } else {
        void run(() => confirmInvoicePaymentReceived(entry), "Invoice marked paid", "The payment didn't save. Check your connection and try again.");
      }
    }
  };

  const actions = invoice?.actions;
  const late = invoice ? unpaidAge(invoice) : null;
  const waitingOnMe = !!actions && (actions.canApprove || actions.canRecordSent || (actions.canConfirmReceived && invoice?.paymentSent != null));
  const revise = () => {
    if (!invoice || saving) return;
    void run(() => reviseInvoice({ id: invoice.id }), "Back to a draft. Correct it and send it again.", "The invoice wasn't reopened. Check your connection and try again.");
  };
  // A Schedule of Values invoice is rewritten line by line and sent again from the billing screen.
  const reviseSchedule = () => router.push({ pathname: "/schedule-invoice/[projectId]", params: { projectId: invoice?.projectId ?? "", edit: invoice?.id ?? "" } });
  const buttons: { label: string; step: Step; variant: "accent" | "tinted"; onPress?: () => void }[] = actions
    ? [
        ...(actions.canEdit ? [{ label: "Edit", step: "idle" as const, variant: "tinted" as const, onPress: () => router.push({ pathname: "/invoice-new/[projectId]", params: { projectId: invoice?.projectId ?? "", edit: invoice?.id ?? "" } }) }] : []),
        ...(actions.canEditSchedule ? [{ label: "Edit", step: "idle" as const, variant: "tinted" as const, onPress: reviseSchedule }] : []),
        ...(actions.canDelete ? [{ label: "Delete", step: "deleting" as const, variant: "tinted" as const }] : []),
        ...(actions.canSubmit ? [{ label: "Submit for approval", step: "submitting" as const, variant: "accent" as const }] : []),
        ...(actions.canVoid ? [{ label: "Void", step: "voiding" as const, variant: "tinted" as const }] : []),
        ...(actions.canRevise ? [{ label: "Revise & resubmit", step: "idle" as const, variant: "accent" as const, onPress: revise }] : []),
        ...(actions.canReviseSchedule ? [{ label: "Revise & resubmit", step: "idle" as const, variant: "accent" as const, onPress: reviseSchedule }] : []),
        ...(actions.canReject ? [{ label: "Reject", step: "rejecting" as const, variant: "tinted" as const }] : []),
        ...(actions.canApprove ? [{ label: "Approve", step: "approving" as const, variant: "accent" as const }] : []),
        ...(actions.canRemoveSent ? [{ label: "Remove payment sent", step: "removingSent" as const, variant: "tinted" as const }] : []),
        ...(actions.canRecordSent ? [{ label: "Record payment sent", step: "sent" as const, variant: "accent" as const }] : []),
        ...(actions.canConfirmReceived ? [{ label: "Confirm payment received", step: "received" as const, variant: "accent" as const }] : []),
        ...(actions.canRemoveReceived ? [{ label: "Remove payment received", step: "removingReceived" as const, variant: "tinted" as const }] : []),
      ]
    : [];
  const sideBySide = buttons.length === 2 && buttons.every((button) => button.label.length <= 8);
  const confirmLabel: Record<Step, string> = {
    idle: "",
    approving: "Confirm approval",
    rejecting: "Reject invoice",
    lines: "Approve the rest",
    sent: "Record payment sent",
    received: "Confirm payment received",
    removingSent: "Remove payment sent",
    removingReceived: "Remove payment received",
    submitting: "Submit for approval",
    deleting: "Delete invoice",
    voiding: "Void invoice",
  };

  const period = invoice ? [dayLabel(invoice.periodStart), dayLabel(invoice.periodEnd)].filter(Boolean).join(" to ") : "";
  const facts = invoice
    ? [
        { label: "Status", value: invoiceStatus(invoice.status, invoice.paymentSent != null) },
        ...(invoice.fromCompany ? [{ label: "From", value: invoice.fromCompany }] : []),
        ...(invoice.toCompany ? [{ label: "To", value: invoice.toCompany }] : []),
        ...(period ? [{ label: "Period", value: period }] : []),
        ...(invoice.submittedAt ? [{ label: "Sent", value: dayLabel(invoice.submittedAt) ?? "" }] : []),
      ]
    : [];
  const totals = invoice
    ? [
        ...(invoice.subtotal != null && invoice.subtotal !== invoice.total ? [{ label: "Subtotal", value: formatMoney(invoice.subtotal) }] : []),
        ...(invoice.retainage ? [{ label: "Retainage held", value: formatMoney(invoice.retainage) }] : []),
        { label: "Total", value: amount },
      ]
    : [];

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
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          paying || choosingLines ? undefined : (
            <RefreshControl refreshing={refreshing} onRefresh={() => void refresh("pull")} tintColor={colors.mutedForeground} />
          )
        }
        contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: (buttons.length > 0 ? 0 : insets.bottom) + space.group }]}
      >
        {invoice && paying ? (
          <View className="gap-group px-margin">
            <View>
              <Text variant="caption" className="font-body-medium">
                Invoice {invoice.number} · {amount}
              </Text>
              <Text accessibilityRole="header" className="mt-inline font-heading-heavy text-[34px] uppercase leading-[40px]">
                {step === "sent" ? "Record payment sent" : "Confirm payment received"}
              </Text>
              <Text className="mt-inline text-muted-foreground">
                {step === "sent"
                  ? `Tells ${sender} that you sent payment for ${amount}. The invoice stays unpaid until they confirm they received it.`
                  : `Marks ${amount} as paid. ${payer} is notified, and the entry is kept in the payment history.`}
              </Text>
            </View>
            <View className="gap-stack">
              <Text className="font-body-semibold">{step === "sent" ? "Date sent" : "Date received"}</Text>
              <View accessibilityRole="radiogroup" className="flex-row gap-stack">
                <Choice label="Today" selected={onToday} disabled={saving} onPress={() => { setOnToday(true); setProblem(null); }} />
                <Choice label="Another day" selected={!onToday} disabled={saving} onPress={() => { setOnToday(false); setProblem(null); }} />
              </View>
              {onToday ? null : (
                <Input
                  accessibilityLabel={step === "sent" ? "Date sent" : "Date received"}
                  placeholder="Month/day/year, such as 6/18/2026"
                  keyboardType="numbers-and-punctuation"
                  value={dateText}
                  onChangeText={(text) => {
                    setDateText(text);
                    setProblem(null);
                  }}
                  editable={!saving}
                />
              )}
            </View>
            <View className="gap-stack">
              <Text className="font-body-semibold">Method (optional)</Text>
              <View accessibilityRole="radiogroup" className="flex-row gap-stack">
                {PAYMENT_METHODS.slice(0, 3).map((entry) => (
                  <Choice key={entry} label={entry} selected={method === entry} disabled={saving} onPress={() => setMethod(method === entry ? null : entry)} />
                ))}
              </View>
              <View accessibilityRole="radiogroup" className="flex-row gap-stack">
                {PAYMENT_METHODS.slice(3).map((entry) => (
                  <Choice key={entry} label={entry} selected={method === entry} disabled={saving} onPress={() => setMethod(method === entry ? null : entry)} />
                ))}
              </View>
            </View>
            <View className="gap-stack">
              <Text className="font-body-semibold">Reference number (optional)</Text>
              <Input
                accessibilityLabel="Reference number"
                placeholder="Check number, ACH trace, confirmation"
                value={reference}
                onChangeText={setReference}
                maxLength={100}
                editable={!saving}
              />
            </View>
            <View className="gap-stack">
              <Text className="font-body-semibold">Note (optional)</Text>
              <Input
                accessibilityLabel="Note"
                value={note}
                onChangeText={setNote}
                maxLength={500}
                multiline
                editable={!saving}
                className="min-h-[88px]"
                style={{ textAlignVertical: "top" }}
              />
            </View>
          </View>
        ) : invoice && choosingLines ? (
          <View>
            <View className="px-margin">
              <Text variant="caption" className="font-body-medium">
                Invoice {invoice.number} · {amount}
              </Text>
              <Text accessibilityRole="header" className="mt-inline font-heading-heavy text-[34px] uppercase leading-[40px]">
                Reject some lines
              </Text>
              <Text className="mt-inline text-muted-foreground">
                Lines you reject go back to {sender} as a separate rejected invoice. Every other line is approved. Nothing is saved until you
                confirm.
              </Text>
            </View>
            <View className="mt-group">
              {invoice.lines.map((line, index) => {
                const why = rejected[line.id];
                const isRejected = why !== undefined;
                const decide = (reject: boolean) => {
                  setProblem(null);
                  setRejected((previous) => ({ ...previous, [line.id]: reject ? (previous[line.id] ?? "") : undefined }));
                };
                return (
                  <View key={line.id}>
                    {index > 0 ? <RowSeparator /> : null}
                    <View className="gap-stack px-margin py-item">
                      <View className="flex-row items-start gap-item">
                        <Text className="flex-1 font-body-semibold">{line.description}</Text>
                        <Text className="font-mono text-[15px] leading-[22px]" style={moneyStyle}>
                          {formatMoney(line.amount)}
                        </Text>
                      </View>
                      <View accessibilityRole="radiogroup" accessibilityLabel={`Decision for ${line.description}`} className="flex-row gap-stack">
                        <Choice label="Approve" selected={!isRejected} disabled={saving} onPress={() => decide(false)} />
                        <Choice label="Reject" selected={isRejected} disabled={saving} onPress={() => decide(true)} />
                      </View>
                      {isRejected ? (
                        <Input
                          accessibilityLabel={`Reason ${sender} will see for ${line.description}`}
                          placeholder={`Reason ${sender} will see`}
                          value={why}
                          onChangeText={(text) => {
                            setProblem(null);
                            setRejected((previous) => ({ ...previous, [line.id]: text }));
                          }}
                          maxLength={500}
                          multiline
                          editable={!saving}
                          className="min-h-[66px]"
                          style={{ textAlignVertical: "top" }}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : (
          <>
            <View className="px-margin">
              {load.state === "loading" ? (
                <View accessibilityLabel="Loading this invoice" className="gap-item">
                  <View className="h-[18px] w-1/2 rounded-control bg-muted" />
                  <View className="h-[40px] w-3/4 rounded-control bg-muted" />
                  <View className="mt-group h-[44px] w-1/2 rounded-control bg-muted" />
                  <View className="mt-group h-[56px] rounded-control bg-muted" />
                  <View className="h-[56px] rounded-control bg-muted" />
                </View>
              ) : null}
              {load.state === "failed" ? (
                <LoadFailed message={load.message} onRetry={load.canRetry ? () => void refresh("first") : undefined} />
              ) : null}
              {invoice ? (
                <View>
                  <View className="flex-row items-center justify-between gap-stack">
                    <Text className="font-mono text-[14px] leading-[20px] text-muted-foreground" style={moneyStyle}>
                      {invoice.number}
                    </Text>
                    <Pill tone={late ? (late.late ? "red" : "amber") : invoice.status === "PAID" ? "green" : waitingOnMe ? "amber" : "neutral"}>
                      {late ? late.label : waitingOnMe ? "Waiting on you" : invoiceStatus(invoice.status, invoice.paymentSent != null)}
                    </Pill>
                  </View>
                  <Text accessibilityRole="header" className="mt-stack font-heading-heavy text-[28px] uppercase leading-[32px]">
                    {invoice.sentByMe ? (invoice.toCompany ?? "Invoice") : (invoice.fromCompany ?? "Invoice")}
                  </Text>
                  <Text className="mt-stack font-mono text-[38px] leading-[46px]" style={moneyStyle} numberOfLines={1} adjustsFontSizeToFit>
                    {amount}
                  </Text>
                  <Text className="mt-inline text-[14px] leading-[19px] text-muted-foreground">
                    {[invoice.periodStart && invoice.periodEnd ? `${dayLabel(invoice.periodStart)} – ${dayLabel(invoice.periodEnd)}` : null, invoice.projectName].filter(Boolean).join(" · ")}
                  </Text>
                  {invoice.status === "APPROVED" && invoice.paymentSent ? (
                    <Text className="mt-inset">
                      {payer} recorded a payment sent: {paymentLine(invoice.paymentSent)}.
                      {invoice.paymentSent.note ? ` ${invoice.paymentSent.note}.` : ""} The invoice stays unpaid until {sender} confirms it was received.
                    </Text>
                  ) : null}
                  {invoice.paymentReceived ? (
                    <Text className="mt-inset">
                      {sender} confirmed payment received: {paymentLine(invoice.paymentReceived)}.
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>

            {invoice?.rejectionReason ? (
              <View>
                <SectionTitle>Why it was rejected</SectionTitle>
                <Text className="px-margin">{invoice.rejectionReason}</Text>
              </View>
            ) : null}
            {invoice?.voidReason ? (
              <View>
                <SectionTitle>Why it was voided</SectionTitle>
                <Text className="px-margin">{invoice.voidReason}</Text>
              </View>
            ) : null}

            {invoice ? (
              <View>
                <SectionTitle>Where it stands</SectionTitle>
                <View className="px-margin">
                  {invoiceTimeline(invoice).map((item, index, all) => (
                    <View key={item.label} className="flex-row gap-item" accessible accessibilityLabel={[item.label, item.detail, item.state === "done" ? "done" : item.state === "waiting" ? "waiting" : "not yet"].filter(Boolean).join(", ")}>
                      <View className="w-[14px] items-center">
                        <View
                          className={
                            item.state === "done"
                              ? "mt-[4px] h-[12px] w-[12px] rounded-full bg-brand dark:bg-foreground"
                              : item.state === "waiting"
                                ? "mt-[4px] h-[12px] w-[12px] rounded-full bg-accent"
                                : "mt-[4px] h-[12px] w-[12px] rounded-full border-2 border-border bg-background"
                          }
                        />
                        {index < all.length - 1 ? <View className="w-[2px] flex-1 bg-border" /> : null}
                      </View>
                      <View className="flex-1 pb-item">
                        <Text className={item.state === "idle" ? "font-body-semibold text-muted-foreground" : "font-body-semibold"}>{item.label}</Text>
                        {item.detail ? <Text variant="caption">{item.detail}</Text> : null}
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {invoice ? (
              <View>
                <SectionTitle>About</SectionTitle>
                {facts.map((fact, index) => (
                  <View key={fact.label}>
                    {index > 0 ? <RowSeparator /> : null}
                    <View className="min-h-[44px] flex-row items-start gap-item px-margin py-item">
                      <Text className="w-[88px] text-muted-foreground">{fact.label}</Text>
                      <Text className="flex-1 text-right font-body-semibold">{fact.value}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {invoice && invoice.lines.length > 0 ? (
              <View>
                <SectionTitle>{invoice.lines.length === 1 ? "Billed on this invoice" : `Billed on this invoice (${invoice.lines.length} lines)`}</SectionTitle>
                {invoice.lines.map((line, index) => (
                  <View key={line.id}>
                    {index > 0 ? <RowSeparator /> : null}
                    <View className="flex-row items-start gap-item px-margin py-item">
                      <View className="flex-1">
                        <Text className="font-body-semibold">{line.description}</Text>
                        {line.note && line.note !== line.description ? (
                          <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{line.note}</Text>
                        ) : null}
                        {line.rejectionReason ? (
                          <Text variant="caption" className="mt-inline font-body-semibold text-foreground">
                            Rejected: {line.rejectionReason}
                          </Text>
                        ) : null}
                      </View>
                      <Text className="font-mono text-[15px] leading-[22px]" style={moneyStyle}>
                        {formatMoney(line.amount)}
                      </Text>
                    </View>
                  </View>
                ))}
                <View className="mt-stack">
                  {totals.map((row) => (
                    <View key={row.label} className="min-h-[32px] flex-row items-center gap-item px-margin">
                      <Text className={row.label === "Total" ? "flex-1 font-body-semibold" : "flex-1 text-muted-foreground"}>{row.label}</Text>
                      <Text className="font-mono text-[15px] leading-[22px]" style={moneyStyle}>
                        {row.value}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {invoice?.notes ? (
              <View>
                <SectionTitle>Notes</SectionTitle>
                <Text className="px-margin">{invoice.notes}</Text>
              </View>
            ) : null}

            {invoice && invoice.history.length > 0 ? (
              <View>
                <SectionTitle>Payment history</SectionTitle>
                {invoice.history.map((event, index) => (
                  <View key={event.id}>
                    {index > 0 ? <RowSeparator /> : null}
                    <View className="px-margin py-item">
                      <Text className="font-body-semibold">{event.label}</Text>
                      <Text variant="caption" className="mt-inline">
                        {[event.company, paymentLine(event.payment)].filter(Boolean).join(" · ")}
                      </Text>
                      {event.payment.note ? <Text variant="caption">{event.payment.note}</Text> : null}
                      {event.reason ? <Text variant="caption">Reason: {event.reason}</Text> : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {invoice ? (
              <View className="gap-stack px-margin pt-pause">
                {invoice.documentUrl ? (
                  <Button variant="tinted" onPress={() => void WebBrowser.openBrowserAsync(invoice.documentUrl ?? invoice.url)}>
                    Open the attached PDF
                  </Button>
                ) : null}
                <Button variant="ghost" onPress={() => void WebBrowser.openBrowserAsync(invoice.url)}>
                  Open this invoice on the website
                </Button>
                <Text variant="caption" className="text-center">
                  Schedule of Values invoices are written and edited on the website for now.
                </Text>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {invoice && buttons.length > 0 ? (
        <View className="bg-background" style={{ paddingBottom: insets.bottom + space.item }}>
          <View style={readable} className="gap-item px-margin pt-item">
            {step === "approving" ? (
              <Text className="font-body-semibold">
                Approve invoice {invoice.number} from {sender} for {amount}?
              </Text>
            ) : null}
            {step === "submitting" ? (
              <View className="gap-stack">
                <Text className="font-body-semibold">
                  Send invoice {invoice.number} to {payer} for {amount}?
                </Text>
                <Toggle label="Attach a PDF copy" detail="The notification email gets a secure download link to the invoice, good for 14 days." value={attachPdf} onChange={setAttachPdf} disabled={saving} />
                {attachPdf && invoice.lines.some((line) => line.note && line.note !== line.description) ? <Toggle label="Show full scope" detail="The PDF carries each item's full write-up." value={fullScope} onChange={setFullScope} disabled={saving} /> : null}
              </View>
            ) : null}
            {step === "deleting" ? (
              <Text className="font-body-semibold">Delete draft invoice {invoice.number}? It can't be brought back.</Text>
            ) : null}
            {step === "rejecting" || step === "removingSent" || step === "removingReceived" || step === "voiding" ? (
              <View className="gap-stack">
                <Text className="font-body-semibold">
                  {step === "voiding"
                    ? `Why is invoice ${invoice.number} being voided? It stays in the history.`
                    : step === "rejecting"
                    ? `What does ${sender} need to fix?`
                    : step === "removingSent"
                      ? `Why is the payment sent being removed? ${sender} will see this.`
                      : `Why is the payment received being removed? The invoice becomes unpaid again, and ${payer} will see this.`}
                </Text>
                <Input
                  accessibilityLabel="Reason"
                  placeholder={step === "voiding" ? "Reason for voiding" : "They will see this reason"}
                  value={reason}
                  onChangeText={(text) => {
                    setReason(text);
                    setProblem(null);
                  }}
                  multiline
                  autoFocus
                  editable={!saving}
                  className="min-h-[88px]"
                  style={{ textAlignVertical: "top" }}
                />
              </View>
            ) : null}
            {choosingLines ? (
              <Text className="font-body-semibold">
                {rejectedCount === 0
                  ? "Choose Reject on the lines to send back."
                  : `Sending back ${rejectedCount === 1 ? "1 line" : `${rejectedCount} lines`} (${formatMoney(rejectedAmount(invoice.lines, rejected))}). The rest is approved.`}
              </Text>
            ) : null}
            {problem ? (
              <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
                {problem}
              </Text>
            ) : null}
            {step === "idle" ? (
              <View className="gap-stack">
                <View className={sideBySide ? "flex-row gap-stack" : "gap-stack"}>
                  {buttons.map((button) => (
                    <Button key={button.label} variant={button.variant} className={sideBySide ? "flex-1" : undefined} onPress={button.onPress ?? (() => show(button.step))}>
                      {button.label}
                    </Button>
                  ))}
                </View>
                {actions?.canRejectLines ? (
                  <Button variant="ghost" onPress={() => show("lines")}>
                    Reject some lines
                  </Button>
                ) : null}
              </View>
            ) : (
              <View className="flex-row items-center gap-stack">
                <Button variant="ghost" className="min-w-[96px]" disabled={saving} onPress={() => show("idle")}>
                  Cancel
                </Button>
                {saving ? (
                  <View accessibilityLabel="Saving" className="min-h-[44px] flex-1 items-center justify-center">
                    <ActivityIndicator color={colors.mutedForeground} />
                  </View>
                ) : (
                  <Button variant={step === "approving" || step === "submitting" || paying || choosingLines ? "accent" : "default"} className="flex-1" onPress={confirm}>
                    {confirmLabel[step]}
                  </Button>
                )}
              </View>
            )}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
