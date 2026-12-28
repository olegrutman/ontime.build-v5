import { describe, expect, it } from "vitest";

import { documentLink, invoiceActions, invoiceSides, invoiceTodo, invoiceVisible, paymentDay, RejectInvoiceInput, RemoveInvoicePaymentInput } from "@/lib/api-schemas/invoices";
import { paymentActions } from "@/lib/invoicePayment";

const SUB = "sub-org";
const GC = "gc-org";
const parties = { issuer: SUB, payers: [GC] };
const act = (status: string, paymentSent: boolean, orgIds: string[]) => invoiceActions({ status, paymentSent, ...invoiceSides(parties, orgIds) });

describe("phone invoice review: who may do what", () => {
  it("lets only the receiving company approve or reject a submitted invoice", () => {
    expect(act("SUBMITTED", false, [GC])).toMatchObject({ canApprove: true, canReject: true });
    expect(act("SUBMITTED", false, [SUB])).toMatchObject({ canApprove: false, canReject: false });
    expect(act("APPROVED", false, [GC])).toMatchObject({ canApprove: false, canReject: false });
    expect(act("SUBMITTED", false, ["someone-else"])).toMatchObject({ canApprove: false, canReject: false });
  });
  it("lets the paying company record payment sent, which never marks the invoice paid", () => {
    expect(act("APPROVED", false, [GC])).toMatchObject({ canRecordSent: true, canConfirmReceived: false });
    expect(act("APPROVED", true, [GC])).toMatchObject({ canRecordSent: false, canRemoveSent: true, canConfirmReceived: false });
    expect(act("SUBMITTED", false, [GC]).canRecordSent).toBe(false);
  });
  it("lets only the issuing company confirm payment received, with or without a payment sent first", () => {
    expect(act("APPROVED", false, [SUB]).canConfirmReceived).toBe(true);
    expect(act("APPROVED", true, [SUB])).toMatchObject({ canConfirmReceived: true, canRemoveSent: false });
    expect(act("PAID", true, [SUB])).toMatchObject({ canConfirmReceived: false, canRemoveReceived: true });
    expect(act("PAID", true, [GC]).canRemoveReceived).toBe(false);
  });
  it("matches the website's payment rules in every state", () => {
    for (const status of ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "PAID", "VOIDED"]) {
      for (const paymentSent of [false, true]) {
        for (const orgIds of [[GC], [SUB], [GC, SUB], []]) {
          const sides = invoiceSides(parties, orgIds);
          const phone = invoiceActions({ status, paymentSent, ...sides });
          const web = paymentActions({ status, paymentSentAt: paymentSent ? "2026-06-18T12:00:00Z" : null, ...sides });
          expect([phone.canRecordSent, phone.canConfirmReceived, phone.canRemoveSent, phone.canRemoveReceived]).toEqual([
            web.canRecordSent, web.canConfirmReceived, web.canCorrectSent, web.canCorrectReceived,
          ]);
        }
      }
    }
  });
  it("counts either buying company as the payer of a supplier's invoice", () => {
    const supplier = { issuer: "supplier-org", payers: ["pricing-owner", "ordering-org"] };
    expect(invoiceSides(supplier, ["ordering-org"])).toEqual({ isIssuer: false, isPayer: true });
    expect(invoiceSides({ issuer: null, payers: [] }, [GC])).toEqual({ isIssuer: false, isPayer: false });
  });
  it("names the next step waiting on the person's company", () => {
    expect(invoiceTodo(act("SUBMITTED", false, [GC]), false)).toBe("Approve or reject");
    expect(invoiceTodo(act("APPROVED", false, [GC]), false)).toBe("Record payment sent");
    expect(invoiceTodo(act("APPROVED", true, [SUB]), true)).toBe("Confirm payment received");
    expect(invoiceTodo(act("APPROVED", false, [SUB]), false)).toBeNull();
    expect(invoiceTodo(act("APPROVED", true, [GC]), true)).toBeNull();
    expect(invoiceTodo(act("PAID", true, [GC]), true)).toBeNull();
  });
  it("keeps a draft to the company writing it", () => {
    expect(invoiceVisible("DRAFT", false, true)).toBe(false);
    expect(invoiceVisible("DRAFT", true, false)).toBe(true);
    expect(invoiceVisible("SUBMITTED", false, true)).toBe(true);
  });
  it("keeps every invoice private to its issuer and payer even when project access returns the row", () => {
    for (const status of ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "PAID", "VOIDED"]) {
      expect(invoiceVisible(status, false, false)).toBe(false);
      expect(invoiceVisible(status, true, false)).toBe(true);
      expect(invoiceVisible(status, false, true)).toBe(status !== "DRAFT");
    }
  });
  it("requires a reason to reject an invoice or remove a payment", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(RejectInvoiceInput.safeParse({ id, reason: "  " }).success).toBe(false);
    expect(RejectInvoiceInput.safeParse({ id, reason: "Wrong quantity on line 2" }).success).toBe(true);
    expect(RemoveInvoicePaymentInput.safeParse({ id, reason: "x" }).success).toBe(false);
  });
  it("keeps the payment day as recorded and drops an expired document link", () => {
    expect(paymentDay("2026-06-18T12:00:00+00:00")).toBe("2026-06-18");
    expect(paymentDay(null)).toBeNull();
    const now = new Date("2026-12-28T00:00:00Z");
    expect(documentLink("https://files.example/a.pdf", "2026-12-20T00:00:00Z", now)).toBe("https://files.example/a.pdf");
    expect(documentLink("https://files.example/a.pdf", "2026-12-01T00:00:00Z", now)).toBeNull();
    expect(documentLink("javascript:alert(1)", "2026-12-20T00:00:00Z", now)).toBeNull();
  });
});
