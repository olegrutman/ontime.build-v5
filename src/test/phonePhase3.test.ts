import { describe, expect, it } from "vitest";

import { invitationBlocker, invitedRoleLabel } from "@/lib/api-schemas/invitations";
import { invoiceActions, lineRejectionsError } from "@/lib/api-schemas/invoices";
import { crewBlocker, forwardBlocker } from "@/lib/api-schemas/orders";
import { coBillableTotals, coOrderTotals, contractMaterialResponsibility } from "@/lib/coSubmissionTotals";

const lines = ["a", "b", "c"];

describe("phone: rejecting some invoice lines", () => {
  it("needs a reason for each rejected line", () => {
    expect(lineRejectionsError(lines, [{ lineId: "a", reason: "no" }])).toBe("Give a reason for each rejected line.");
    expect(lineRejectionsError(lines, [{ lineId: "a", reason: "Not installed yet" }])).toBeNull();
  });
  it("keeps at least one line approved", () => {
    const all = lines.map((lineId) => ({ lineId, reason: "Not installed yet" }));
    expect(lineRejectionsError(lines, all)).toBe("To send back every line, reject the whole invoice instead.");
  });
  it("refuses no lines, a line twice, and a line of another invoice", () => {
    expect(lineRejectionsError(lines, [])).toBe("Choose at least one line to reject.");
    expect(lineRejectionsError(lines, [{ lineId: "a", reason: "Wrong" }, { lineId: "a", reason: "Wrong" }])).toBe("Reject each line only once.");
    expect(lineRejectionsError(lines, [{ lineId: "z", reason: "Wrong" }])).toBe("This invoice changed. Refresh and choose the lines again.");
  });
  it("is offered only to the paying company, on a submitted invoice with more than one line", () => {
    const base = { paymentSent: false, isIssuer: false, isPayer: true };
    expect(invoiceActions({ ...base, status: "SUBMITTED", lineCount: 2 }).canRejectLines).toBe(true);
    expect(invoiceActions({ ...base, status: "SUBMITTED", lineCount: 1 }).canRejectLines).toBe(false);
    expect(invoiceActions({ ...base, status: "APPROVED", lineCount: 2 }).canRejectLines).toBe(false);
    expect(invoiceActions({ ...base, isPayer: false, isIssuer: true, status: "SUBMITTED", lineCount: 2 }).canRejectLines).toBe(false);
  });
});

describe("phone: project invitations", () => {
  it("lets a project manager answer for their main company", () => {
    expect(invitationBlocker({ status: "INVITED", mayAnswer: true, forMainCompany: true })).toBeNull();
  });
  it("says why others can't answer", () => {
    expect(invitationBlocker({ status: "INVITED", mayAnswer: false, forMainCompany: true })).toMatch(/project manager/);
    expect(invitationBlocker({ status: "INVITED", mayAnswer: true, forMainCompany: false })).toMatch(/another of your companies/);
  });
  it("has nothing to say once answered, and never shows a role code", () => {
    expect(invitationBlocker({ status: "ACCEPTED", mayAnswer: false, forMainCompany: false })).toBeNull();
    expect(invitedRoleLabel("TC")).toBe("Subcontractor");
    expect(invitedRoleLabel("FC")).toBe("Crew");
    expect(invitedRoleLabel("XYZ")).toBe("Project company");
  });
});

describe("phone: sending approved crew work to the General Contractor", () => {
  const ready = { keptInternal: false, mayApprove: true, contractorKnown: true, pricingType: "tm", nteCap: null, pendingEntries: 0 };
  it("can be sent once nothing stops it", () => {
    expect(forwardBlocker(ready)).toBeNull();
  });
  it("is stopped by internal-only work, missing permission, no General Contractor, a missing maximum and waiting hours", () => {
    expect(forwardBlocker({ ...ready, keptInternal: true })).toMatch(/own cost/);
    expect(forwardBlocker({ ...ready, mayApprove: false })).toMatch(/approval permission/);
    expect(forwardBlocker({ ...ready, contractorKnown: false })).toMatch(/No General Contractor/);
    expect(forwardBlocker({ ...ready, pricingType: "nte", nteCap: 0 })).toMatch(/not-to-exceed maximum/);
    expect(forwardBlocker({ ...ready, pricingType: "nte", nteCap: 5000 })).toBeNull();
    expect(forwardBlocker({ ...ready, pendingEntries: 2 })).toMatch(/waiting hours/);
  });
  it("no longer sends an approved order to the website", () => {
    expect(crewBlocker({ crewApproved: true, mayApprove: true, crewBillableEntries: 0, hoursReviewed: false })).toBe("Crew work is approved.");
  });
});

describe("order totals frozen when an order is sent upstream", () => {
  const labor = (over: Record<string, unknown>) => ({ is_actual_cost: false, entered_by_role: "TC", pricing_mode: "hourly", hours: 0, line_total: 0, co_line_item_id: "i1", org_id: "sub", ...over });
  const input = {
    co: { use_fc_pricing_base: false, tc_submitted_price: null } as never,
    lineItems: [{ id: "i1", labor_pricing_method: "manual" }] as never,
    laborEntries: [
      labor({ line_total: 650, hours: 10 }),
      labor({ entered_by_role: "FC", org_id: "crew", line_total: 400, hours: 8, crew_review_status: "approved" }),
      labor({ is_actual_cost: true, line_total: 999 }),
    ] as never,
    materials: [{ billed_amount: 200, line_cost: 150, markup_amount: 50 }] as never,
    equipment: [{ billed_amount: 100, cost: 80, markup_amount: 20 }] as never,
  };
  it("counts the Subcontractor's own billable labor once, never the crew's cost or private costs", () => {
    const totals = coOrderTotals(input);
    expect(totals.tcLaborTotal).toBe(650);
    expect(totals.fcLaborTotal).toBe(400);
    expect(totals.grandTotal).toBe(950);
  });
  it("leaves out materials the General Contractor buys", () => {
    const totals = coOrderTotals(input);
    const shared = { co: input.co, materialsTotal: totals.materialsTotal, equipmentTotal: totals.equipmentTotal, finalizedApprovalAmount: null, approvedTcBillableToGC: totals.approvedTcBillableToGC };
    expect(coBillableTotals({ ...shared, contractMaterialResponsibility: "TC" }).billableGrandTotal).toBe(950);
    expect(coBillableTotals({ ...shared, contractMaterialResponsibility: "GC" }).billableGrandTotal).toBe(750);
  });
  it("takes material responsibility from the trade agreement before the owner's", () => {
    expect(contractMaterialResponsibility([{ from_role: "Owner", material_responsibility: "TC" }, { from_role: "Subcontractor", material_responsibility: "GC" }])).toBe("GC");
    expect(contractMaterialResponsibility([])).toBe("TC");
  });
});
