import { dayLabel, paymentLine } from "./invoice-review";

export type StepState = "done" | "waiting" | "idle";

export interface Stage<T> {
  key: string;
  title: string;
  total: number;
  /** Something in this stage waits on the person's company. */
  yours: boolean;
  data: T[];
}

function stage<T>(key: string, title: string, data: T[], amount: (item: T) => number, yours: (item: T) => boolean): Stage<T> {
  const cents = data.reduce((sum, item) => sum + Math.round(amount(item) * 100), 0);
  return { key, title, total: cents / 100, yours: data.some(yours), data };
}

/**
 * A project's orders by where they stand: what waits on the company, work under way, approved, then closed.
 * Each order sits in exactly one stage, in the order the server sent it; Closed shows only when it holds something.
 */
export function orderStages<T extends { amount: number; yourMove: boolean; closed: boolean; trail: { tone: string } }>(orders: T[]): Stage<T>[] {
  const sets: T[][] = [[], [], [], []];
  for (const order of orders) sets[order.closed ? 3 : order.yourMove ? 0 : order.trail.tone === "approved" ? 2 : 1]!.push(order);
  const make = (key: string, title: string, data: T[]) => stage(key, title, data, (order) => order.amount, (order) => order.yourMove && !order.closed);
  const stages = [make("review", "Your review", sets[0]!), make("progress", "In progress", sets[1]!), make("approved", "Approved", sets[2]!)];
  return sets[3]!.length > 0 ? [...stages, make("closed", "Closed", sets[3]!)] : stages;
}

type InvoiceLike = { status: string; total: number; paymentSent: boolean; todo: string | null };

/**
 * A project's invoices along the way to being paid: To approve, Unpaid, Payment sent, Paid.
 * Drafts and rejected or voided invoices get a stage only when there are any.
 */
export function invoiceStages<T extends InvoiceLike>(invoices: T[]): Stage<T>[] {
  const make = (key: string, title: string, keep: (invoice: T) => boolean) =>
    stage(key, title, invoices.filter(keep), (invoice) => invoice.total, (invoice) => invoice.todo != null);
  const known = ["DRAFT", "SUBMITTED", "APPROVED", "PAID"];
  const drafts = make("draft", "Drafts", (invoice) => invoice.status === "DRAFT");
  const closed = make("closed", "Closed", (invoice) => !known.includes(invoice.status));
  return [
    ...(drafts.data.length > 0 ? [drafts] : []),
    make("approve", "To approve", (invoice) => invoice.status === "SUBMITTED"),
    make("unpaid", "Unpaid", (invoice) => invoice.status === "APPROVED" && !invoice.paymentSent),
    make("sent", "Payment sent", (invoice) => invoice.status === "APPROVED" && invoice.paymentSent),
    make("paid", "Paid", (invoice) => invoice.status === "PAID"),
    ...(closed.data.length > 0 ? [closed] : []),
  ];
}

export type InvoiceSide = "all" | "sent" | "received";

/** The Sent / Received choice above an invoice list, with a count each; empty when the company's invoices all go one way, since there is nothing to separate. */
export function invoiceSides(invoices: { sentByMe: boolean }[]): { key: InvoiceSide; label: string; count: number }[] {
  const sent = invoices.filter((invoice) => invoice.sentByMe).length;
  const received = invoices.length - sent;
  if (sent === 0 || received === 0) return [];
  return [
    { key: "all", label: "All", count: invoices.length },
    { key: "sent", label: "Sent", count: sent },
    { key: "received", label: "Received", count: received },
  ];
}

/** The invoices on one side: those the company sent, those it received, or all of them. */
export function onInvoiceSide<T extends { sentByMe: boolean }>(invoices: T[], side: InvoiceSide): T[] {
  return side === "all" ? invoices : invoices.filter((invoice) => invoice.sentByMe === (side === "sent"));
}

/** The stage a list opens on: the first holding something that waits on the company, else the first holding anything, else the first. */
export function startingStage(stages: { key: string; yours: boolean; data: unknown[] }[]): string {
  return (stages.find((item) => item.yours) ?? stages.find((item) => item.data.length > 0) ?? stages[0])?.key ?? "";
}

/** The five bars on an invoice card: Draft, Sent, Approved, Payment sent, Paid. A rejected or voided invoice shows none reached. */
export function invoiceSteps(status: string, paymentSent: boolean): StepState[] {
  const reached = status === "DRAFT" ? 1 : status === "SUBMITTED" ? 2 : status === "APPROVED" ? (paymentSent ? 4 : 3) : status === "PAID" ? 5 : 0;
  if (reached === 0) return ["idle", "idle", "idle", "idle", "idle"];
  return [0, 1, 2, 3, 4].map((step) => (step < reached ? "done" : step === reached ? "waiting" : "idle"));
}

/** "39d unpaid" for an approved invoice, counted from its approval as the website does; late after 30 days. Null when it isn't waiting or the date is unknown. */
export function unpaidAge(invoice: { status: string; approvedAt?: string | null | undefined }, now: Date = new Date()): { label: string; late: boolean; days: number } | null {
  if (invoice.status !== "APPROVED" || !invoice.approvedAt) return null;
  const days = Math.floor((now.getTime() - new Date(invoice.approvedAt).getTime()) / 86_400_000);
  if (!Number.isFinite(days) || days < 0) return null;
  return { label: days === 0 ? "Today" : `${days}d unpaid`, late: days > 30, days };
}

export interface TimelineStep {
  label: string;
  detail: string | null;
  state: StepState;
}

type Payment = { date: string | null; method: string | null; reference: string | null } | null;

/** "Where it stands" on an invoice: each step from written to paid, with what is known about it and the one being waited on. */
export function invoiceTimeline(invoice: {
  status: string;
  toCompany: string | null;
  fromCompany: string | null;
  submittedAt: string | null;
  paymentSent: Payment;
  paymentReceived: Payment;
}): TimelineStep[] {
  const payer = invoice.toCompany ?? "The paying company";
  const sender = invoice.fromCompany ?? "The sender";
  const status = invoice.status;
  const sent: TimelineStep = { label: `Sent to ${invoice.toCompany ?? "the paying company"}`, detail: dayLabel(invoice.submittedAt), state: status === "DRAFT" ? "waiting" : "done" };
  if (status === "REJECTED" || status === "VOIDED")
    return [{ label: "Written", detail: null, state: "done" }, sent, { label: status === "REJECTED" ? "Rejected" : "Voided", detail: null, state: "waiting" }];
  const approved = status === "APPROVED" || status === "PAID";
  const paid = status === "PAID";
  const paySent = paid || (approved && invoice.paymentSent != null);
  return [
    { label: "Written", detail: null, state: "done" },
    sent,
    { label: approved ? "Approved" : "Approval", detail: approved ? null : `${payer} approves or rejects it`, state: approved ? "done" : status === "SUBMITTED" ? "waiting" : "idle" },
    {
      label: "Payment sent",
      detail: invoice.paymentSent ? paymentLine(invoice.paymentSent) || null : paid ? null : `${payer} records it`,
      state: paySent ? "done" : approved ? "waiting" : "idle",
    },
    {
      label: "Paid",
      detail: invoice.paymentReceived ? paymentLine(invoice.paymentReceived) || null : `${sender} confirms it arrived`,
      state: paid ? "done" : paySent ? "waiting" : "idle",
    },
  ];
}

export type MarkTone = "green" | "amber" | "red" | "neutral";

/** The small status mark on an invoice in the list: how long it has gone unpaid when approved, else where it stands in two words. */
export function invoiceMark(invoice: { status: string; paymentSent: boolean; approvedAt?: string | null | undefined }, now: Date = new Date()): { label: string; tone: MarkTone } {
  if (invoice.status === "APPROVED" && invoice.paymentSent) return { label: "Payment sent", tone: "neutral" };
  const age = unpaidAge(invoice, now);
  if (age) return { label: age.days === 0 ? "Approved today" : age.label, tone: age.late ? "red" : "amber" };
  if (invoice.status === "APPROVED") return { label: "Unpaid", tone: "amber" };
  if (invoice.status === "SUBMITTED") return { label: "To approve", tone: "amber" };
  if (invoice.status === "PAID") return { label: "Paid", tone: "green" };
  if (invoice.status === "REJECTED") return { label: "Rejected", tone: "red" };
  return { label: invoice.status === "DRAFT" ? "Draft" : invoice.status === "VOIDED" ? "Voided" : "Other", tone: "neutral" };
}

/**
 * The stamp on the paper invoice: where it stands in one or two words, and beneath it whose turn it is or what was recorded.
 * `waitingOnMe` is whether the person's company has the next step.
 */
export function invoiceStamp(
  invoice: { status: string; toCompany: string | null; approvedAt?: string | null | undefined; paymentSent: Payment; paymentReceived: Payment },
  waitingOnMe: boolean,
  now: Date = new Date(),
): { title: string; detail: string | null; tone: MarkTone } {
  const turn = waitingOnMe ? "Waiting on you" : null;
  switch (invoice.status) {
    case "DRAFT":
      return { title: "Draft", detail: "Not sent yet", tone: "neutral" };
    case "SUBMITTED":
      return { title: "To approve", detail: turn ?? `Waiting on ${invoice.toCompany ?? "the paying company"}`, tone: "amber" };
    case "APPROVED": {
      if (invoice.paymentSent) return { title: "Payment sent", detail: turn ?? (paymentLine(invoice.paymentSent) || null), tone: waitingOnMe ? "amber" : "neutral" };
      const age = unpaidAge(invoice, now);
      const days = age ? (age.days === 0 ? "Approved today" : `${age.days} ${age.days === 1 ? "day" : "days"}`) : null;
      return { title: "Unpaid", detail: [turn, days].filter(Boolean).join(" · ") || null, tone: age?.late ? "red" : "amber" };
    }
    case "PAID":
      return { title: "Paid", detail: invoice.paymentReceived ? paymentLine(invoice.paymentReceived) || null : null, tone: "green" };
    case "REJECTED":
      return { title: "Rejected", detail: null, tone: "red" };
    case "VOIDED":
      return { title: "Voided", detail: null, tone: "neutral" };
    default:
      return { title: "Other", detail: null, tone: "neutral" };
  }
}
