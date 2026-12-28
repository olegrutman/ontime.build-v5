import { describe, expect, it } from "bun:test";

import { dayLabel, invoiceSections, invoiceStatus, localDay, parsePaymentDate, paymentLine } from "./invoice-review";

describe("payment date typed on the phone", () => {
  const today = "2026-12-28";
  it("reads a date the way people type it", () => {
    expect(parsePaymentDate("12/20/2026", today)).toBe("2026-12-20");
    expect(parsePaymentDate("12/20/26", today)).toBe("2026-12-20");
    expect(parsePaymentDate(" 6-18-2026 ", today)).toBe("2026-06-18");
    expect(parsePaymentDate("12/28", today)).toBe("2026-12-28");
  });
  it("takes a date without a year as the latest such day", () => {
    expect(parsePaymentDate("12/30", today)).toBe("2025-12-30");
    expect(parsePaymentDate("1/2", "2027-01-05")).toBe("2027-01-02");
  });
  it("refuses a day after today and anything that is not a day", () => {
    expect(parsePaymentDate("12/29/2026", today)).toBeNull();
    expect(parsePaymentDate("2/30/2026", today)).toBeNull();
    expect(parsePaymentDate("13/1/2026", today)).toBeNull();
    expect(parsePaymentDate("yesterday", today)).toBeNull();
    expect(parsePaymentDate("", today)).toBeNull();
  });
  it("uses the person's own calendar day", () => {
    expect(localDay(new Date(2026, 11, 28, 23, 30))).toBe("2026-12-28");
  });
});

describe("invoice wording on the phone", () => {
  it("keeps a sent payment apart from a paid invoice", () => {
    expect(invoiceStatus("APPROVED", false)).toBe("Approved, not paid");
    expect(invoiceStatus("APPROVED", true)).toBe("Payment sent, not confirmed");
    expect(invoiceStatus("PAID", true)).toBe("Paid");
    expect(invoiceStatus("SOMETHING_NEW", false)).toBe("Other");
  });
  it("writes a payment on one line", () => {
    expect(paymentLine({ date: "2026-06-18", method: "Check", reference: "1042" })).toBe("Jun 18, 2026 · Check · Ref 1042");
    expect(paymentLine({ date: "2026-06-18", method: null, reference: null })).toBe("Jun 18, 2026");
    expect(dayLabel(null)).toBeNull();
  });
  it("lists the person's own next steps first and paid invoices last", () => {
    const list = [
      { id: "a", status: "PAID", todo: null },
      { id: "b", status: "APPROVED", todo: "Record payment sent" },
      { id: "c", status: "SUBMITTED", todo: null },
      { id: "d", status: "SUBMITTED", todo: "Approve or reject" },
    ];
    expect(invoiceSections(list).map((section) => [section.title, section.data.map((invoice) => invoice.id)])).toEqual([
      ["Waiting on you", ["b", "d"]],
      ["Open", ["c"]],
      ["Paid", ["a"]],
    ]);
  });
});
