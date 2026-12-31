import { describe, expect, test } from "bun:test";

import { invoiceMark, invoiceSides, invoiceStages, invoiceStamp, invoiceSteps, invoiceTimeline, onInvoiceSide, orderStages, startingStage, unpaidAge } from "./pipeline";

const order = (amount: number, yourMove: boolean, tone: string, closed = false) => ({ amount, yourMove, closed, trail: { tone } });
const invoice = (status: string, total: number, paymentSent = false, todo: string | null = null) => ({ status, total, paymentSent, todo });

describe("order stages", () => {
  test("each order sits in one stage and totals add up to the cent", () => {
    const stages = orderStages([order(0.1, true, "pending"), order(0.2, true, "pending"), order(50, false, "pending"), order(70, false, "approved")]);
    expect(stages.map((s) => [s.key, s.data.length, s.total])).toEqual([["review", 2, 0.3], ["progress", 1, 50], ["approved", 1, 70]]);
    expect(stages[0]!.yours).toBe(true);
  });
  test("a closed order never counts as waiting, and Closed shows only when filled", () => {
    const stages = orderStages([order(10, true, "rejected", true)]);
    expect(stages.map((s) => s.key)).toEqual(["review", "progress", "approved", "closed"]);
    expect(stages[0]!.data).toHaveLength(0);
    expect(startingStage(stages)).toBe("closed");
  });
});

describe("invoice stages", () => {
  test("approved invoices split by whether a payment was recorded; drafts are not billed stages unless present", () => {
    const stages = invoiceStages([invoice("SUBMITTED", 100, false, "Approve or reject"), invoice("APPROVED", 200), invoice("APPROVED", 300, true), invoice("PAID", 400), invoice("VOIDED", 5)]);
    expect(stages.map((s) => [s.key, s.total])).toEqual([["approve", 100], ["unpaid", 200], ["sent", 300], ["paid", 400], ["closed", 5]]);
    expect(startingStage(stages)).toBe("approve");
  });
  test("opens on the first filled stage when nothing waits on the company", () => {
    expect(startingStage(invoiceStages([invoice("PAID", 1)]))).toBe("paid");
    expect(startingStage(invoiceStages([]))).toBe("approve");
  });
});

test("invoice steps follow the status", () => {
  expect(invoiceSteps("SUBMITTED", false)).toEqual(["done", "done", "waiting", "idle", "idle"]);
  expect(invoiceSteps("APPROVED", false)).toEqual(["done", "done", "done", "waiting", "idle"]);
  expect(invoiceSteps("APPROVED", true)).toEqual(["done", "done", "done", "done", "waiting"]);
  expect(invoiceSteps("PAID", true)).toEqual(["done", "done", "done", "done", "done"]);
  expect(invoiceSteps("VOIDED", false)).toEqual(["idle", "idle", "idle", "idle", "idle"]);
});

test("unpaid age is late after 30 days and only for approved invoices", () => {
  const now = new Date("2026-12-29T12:00:00Z");
  expect(unpaidAge({ status: "APPROVED", approvedAt: "2026-11-20T12:00:00Z" }, now)).toEqual({ label: "39d unpaid", late: true, days: 39 });
  expect(unpaidAge({ status: "APPROVED", approvedAt: "2026-11-29T12:00:00Z" }, now)).toEqual({ label: "30d unpaid", late: false, days: 30 });
  expect(unpaidAge({ status: "PAID", approvedAt: "2026-11-20T12:00:00Z" }, now)).toBeNull();
});

test("the timeline waits on confirmation once a payment is recorded", () => {
  const steps = invoiceTimeline({ status: "APPROVED", toCompany: "Haley", fromCompany: "IMIS", submittedAt: "2026-11-17", paymentSent: { date: "2026-12-18", method: "Check", reference: null }, paymentReceived: null });
  expect(steps.map((s) => s.state)).toEqual(["done", "done", "done", "done", "waiting"]);
  expect(steps[3]!.detail).toBe("Dec 18, 2026 · Check");
  expect(steps[4]!.detail).toBe("IMIS confirms it arrived");
});

describe("paper invoice stamp and list mark", () => {
  const now = new Date("2026-12-30T12:00:00Z");
  const base = { toCompany: "Haley Custom Homes", paymentSent: null, paymentReceived: null };
  test("a submitted invoice says whose turn it is", () => {
    expect(invoiceStamp({ ...base, status: "SUBMITTED" }, true, now)).toEqual({ title: "To approve", detail: "Waiting on you", tone: "amber" });
    expect(invoiceStamp({ ...base, status: "SUBMITTED" }, false, now).detail).toBe("Waiting on Haley Custom Homes");
  });
  test("an approved invoice counts days from approval and turns red after 30", () => {
    expect(invoiceStamp({ ...base, status: "APPROVED", approvedAt: "2026-11-21T12:00:00Z" }, false, now)).toEqual({ title: "Unpaid", detail: "39 days", tone: "red" });
    expect(invoiceStamp({ ...base, status: "APPROVED", approvedAt: "2026-12-29T12:00:00Z" }, true, now)).toEqual({ title: "Unpaid", detail: "Waiting on you · 1 day", tone: "amber" });
    expect(invoiceMark({ status: "APPROVED", paymentSent: false, approvedAt: "2026-11-21T12:00:00Z" }, now)).toEqual({ label: "39d unpaid", tone: "red" });
  });
  test("a recorded payment is not stamped Paid until it is confirmed", () => {
    const sent = { date: "2026-12-20", method: "Check", reference: "4471" };
    expect(invoiceStamp({ ...base, status: "APPROVED", paymentSent: sent }, false, now)).toEqual({ title: "Payment sent", detail: "Dec 20, 2026 · Check · Ref 4471", tone: "neutral" });
    expect(invoiceMark({ status: "APPROVED", paymentSent: true, approvedAt: "2026-11-21T12:00:00Z" }, now).label).toBe("Payment sent");
    expect(invoiceStamp({ ...base, status: "PAID", paymentSent: sent, paymentReceived: { date: "2026-12-22", method: null, reference: null } }, false, now)).toEqual({ title: "Paid", detail: "Dec 22, 2026", tone: "green" });
  });
});

describe("invoices sent and received", () => {
  const rows = [{ id: "a", sentByMe: true }, { id: "b", sentByMe: false }, { id: "c", sentByMe: false }];
  test("counts each side and keeps only that side's invoices", () => {
    expect(invoiceSides(rows).map((side) => [side.key, side.count])).toEqual([["all", 3], ["sent", 1], ["received", 2]]);
    expect(onInvoiceSide(rows, "sent").map((row) => row.id)).toEqual(["a"]);
    expect(onInvoiceSide(rows, "received").map((row) => row.id)).toEqual(["b", "c"]);
    expect(onInvoiceSide(rows, "all")).toHaveLength(3);
  });
  test("offers no choice when every invoice goes the same way", () => {
    expect(invoiceSides([{ sentByMe: true }, { sentByMe: true }])).toEqual([]);
    expect(invoiceSides([])).toEqual([]);
  });
});
