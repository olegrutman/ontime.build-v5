const STATUS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Waiting for approval",
  APPROVED: "Approved, not paid",
  REJECTED: "Rejected",
  PAID: "Paid",
  VOIDED: "Voided",
};

/** An invoice's status in plain words; one this version doesn't know reads "Other". */
export function invoiceStatus(status: string, paymentSent: boolean): string {
  if (status === "APPROVED" && paymentSent) return "Payment sent, not confirmed";
  return STATUS[status] ?? "Other";
}

export const PAYMENT_METHODS = ["Check", "ACH", "Wire", "Card", "Other"] as const;

const pad = (value: number) => String(value).padStart(2, "0");

/** Today's date where the person is, "2026-06-18". */
export function localDay(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * A payment date the way people type it — "6/18", "6/18/26", "06/18/2026" — as "2026-06-18".
 * Null for anything that is not a real day, or a day after today. A date typed without a year is the latest such day.
 */
export function parsePaymentDate(text: string, today: string): string | null {
  const match = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(text.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const thisYear = Number(today.slice(0, 4));
  const build = (year: number) => {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return `${year}-${pad(month)}-${pad(day)}`;
  };
  if (match[3]) {
    const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
    const value = build(year);
    return value && value <= today ? value : null;
  }
  const value = build(thisYear);
  if (value && value <= today) return value;
  return build(thisYear - 1);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Jun 18, 2026" for a saved day such as "2026-06-18"; the text as saved when it isn't one. */
export function dayLabel(saved: string | null): string | null {
  if (!saved) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(saved);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && month ? `${month} ${Number(match[3])}, ${match[1]}` : saved;
}

/** One line for a recorded payment: "Jun 18, 2026 · Check · Ref 1042". */
export function paymentLine(payment: { date: string | null; method: string | null; reference: string | null }): string {
  return [dayLabel(payment.date), payment.method, payment.reference ? `Ref ${payment.reference}` : null].filter(Boolean).join(" · ");
}

export type InvoiceGroup<T> = { key: string; title: string; data: T[] };

/** A project's invoices under what the person has to do with them: their own next steps first, paid ones last. */
export function invoiceSections<T extends { status: string; todo: string | null }>(invoices: T[]): InvoiceGroup<T>[] {
  const waiting = invoices.filter((invoice) => invoice.todo);
  const rest = invoices.filter((invoice) => !invoice.todo);
  const closed = (status: string) => status === "PAID" || status === "VOIDED";
  return [
    { key: "todo", title: "Waiting on you", data: waiting },
    { key: "open", title: "Open", data: rest.filter((invoice) => !closed(invoice.status)) },
    { key: "paid", title: "Paid", data: rest.filter((invoice) => invoice.status === "PAID") },
    { key: "voided", title: "Voided", data: rest.filter((invoice) => invoice.status === "VOIDED") },
  ].filter((section) => section.data.length > 0);
}

export type LineRejection = { lineId: string; reason: string };

/**
 * The line rejections to send, or what still stops them: at least one line rejected, at least one kept, and a
 * reason the sender can read for every rejected line. `rejected` holds the reason typed for each rejected line.
 */
export function lineRejections(
  lineIds: readonly string[],
  rejected: Readonly<Record<string, string | undefined>>,
): { problem: string | null; rejections: LineRejection[] } {
  const rejections = lineIds.flatMap((lineId): LineRejection[] => {
    const reason = rejected[lineId];
    return reason === undefined ? [] : [{ lineId, reason: reason.trim() }];
  });
  if (rejections.length === 0) return { problem: "Choose Reject on at least one line, or go back and approve the whole invoice.", rejections: [] };
  if (rejections.length >= lineIds.length) return { problem: "To send back every line, go back and reject the whole invoice instead.", rejections: [] };
  if (rejections.some((entry) => entry.reason.length < 3)) return { problem: "Write why each rejected line is rejected. The sender will see it.", rejections: [] };
  return { problem: null, rejections };
}

/** What the rejected lines add up to. */
export function rejectedAmount(lines: readonly { id: string; amount: number }[], rejected: Readonly<Record<string, string | undefined>>): number {
  const cents = lines.filter((line) => rejected[line.id] !== undefined).reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  return cents / 100;
}
