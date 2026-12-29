import { describe, expect, it } from "vitest";

import { coEffectiveAssignee, coSendRules, coSubmitLabel } from "@/lib/coSendRules";
import { coViewerTotals } from "@/lib/coSubmissionTotals";
import type { ChangeOrder, COEquipmentItem, COLaborEntry, COLineItem, COMaterialItem } from "@/types/changeOrder";

const order = (patch: Partial<ChangeOrder> = {}) =>
  ({ org_id: "tc", assigned_to_org_id: "gc", status: "draft", pricing_type: "fixed", created_by_role: "TC", created_by_user_id: "me", ...patch }) as ChangeOrder;
const as = (who: "GC" | "TC" | "FC", myOrgId: string, co: ChangeOrder, extra: { collaborators?: { organization_id: string }[]; userId?: string; assignee?: string | null } = {}) =>
  coSendRules({
    co,
    isGC: who === "GC",
    isTC: who === "TC",
    isFC: who === "FC",
    myOrgId,
    userId: extra.userId ?? "me",
    collaborators: extra.collaborators ?? [],
    effectiveAssignee: extra.assignee === undefined ? coEffectiveAssignee(co, null) : extra.assignee,
  });

describe("sending an order: who it goes to", () => {
  it("is the company it is routed to", () => {
    expect(coEffectiveAssignee(order(), "other")).toBe("gc");
  });
  it("falls back to the company's default recipient when routed to nobody or to itself", () => {
    expect(coEffectiveAssignee(order({ assigned_to_org_id: null }), "gc")).toBe("gc");
    expect(coEffectiveAssignee(order({ assigned_to_org_id: "tc" }), "gc")).toBe("gc");
    expect(coEffectiveAssignee(order({ assigned_to_org_id: "tc" }), "tc")).toBeNull();
    expect(coEffectiveAssignee(order({ assigned_to_org_id: null }), null)).toBeNull();
  });
});

describe("sending an order: who may send, resubmit and recall", () => {
  it("lets the owning Subcontractor submit a draft and resubmit one that was sent back", () => {
    expect(as("TC", "tc", order()).canSubmit).toBe(true);
    expect(as("TC", "tc", order({ status: "rejected" })).canSubmit).toBe(true);
  });
  it("never offers submit once it is sent, approved or withdrawn", () => {
    for (const status of ["submitted", "approved", "contracted", "withdrawn"] as const) {
      expect(as("TC", "tc", order({ status })).canSubmit).toBe(false);
    }
  });
  it("needs a company to send to", () => {
    expect(as("TC", "tc", order({ assigned_to_org_id: null }), { assignee: null }).canSubmit).toBe(false);
  });
  it("keeps the assigned Subcontractor from submitting a General Contractor's draft until it is handed over", () => {
    const fromGC = order({ org_id: "gc", assigned_to_org_id: "tc", created_by_role: "GC" });
    expect(as("TC", "tc", fromGC).canSubmit).toBe(false);
    expect(as("TC", "tc", { ...fromGC, status: "work_in_progress" } as ChangeOrder).canSubmit).toBe(true);
  });
  it("lets only the General Contractor's creator hand a draft over for pricing", () => {
    const fromGC = order({ org_id: "gc", assigned_to_org_id: "tc", created_by_role: "GC" });
    expect(as("GC", "gc", fromGC).canSendToWIP).toBe(true);
    expect(as("GC", "gc", fromGC, { userId: "colleague" }).canSendToWIP).toBe(false);
    expect(as("GC", "gc", { ...fromGC, status: "work_in_progress" } as ChangeOrder).canSendToWIP).toBe(false);
    expect(as("GC", "gc", fromGC).canSubmit).toBe(false);
  });
  it("gives a collaborating Crew no primary submit", () => {
    expect(as("FC", "fc", order({ status: "work_in_progress" }), { collaborators: [{ organization_id: "fc" }] }).canSubmit).toBe(false);
  });
  it("lets a Crew submit its own order to the company that hired it", () => {
    expect(as("FC", "fc", order({ org_id: "fc", assigned_to_org_id: "tc", created_by_role: "FC" })).canSubmit).toBe(true);
  });
  it("holds a recalled crew order until the crew's work is approved and billed upstream", () => {
    const crewDraft = order({ created_by_role: "FC" });
    expect(as("TC", "tc", crewDraft).canSubmit).toBe(false);
    expect(as("TC", "tc", { ...crewDraft, crew_approved_at: "2026-06-18T00:00:00Z" } as ChangeOrder).canSubmit).toBe(true);
    expect(as("TC", "tc", { ...crewDraft, crew_approved_at: "2026-06-18T00:00:00Z", kept_internal: true } as ChangeOrder).canSubmit).toBe(false);
  });
  it("offers recall only while the order is waiting for review", () => {
    expect(as("TC", "tc", order({ status: "submitted" })).canRecall).toBe(true);
    expect(as("TC", "tc", order()).canRecall).toBe(false);
    expect(as("TC", "tc", order({ status: "approved" })).canRecall).toBe(false);
    expect(as("GC", "gc", order({ status: "submitted" })).canRecall).toBe(false);
  });
});

describe("sending an order: the button's words", () => {
  it("names what is being sent by pricing model", () => {
    expect(coSubmitLabel(order(), false, "Haley Custom Homes")).toBe("Submit scope & price");
    expect(coSubmitLabel(order({ pricing_type: "tm" }), false, "Haley Custom Homes")).toBe("Submit hours & materials");
    expect(coSubmitLabel(order({ pricing_type: "nte" }), false, "Haley Custom Homes")).toBe("Submit rates & ceiling");
  });
  it("says Resubmit after a send-back and names the General Contractor after internal approval", () => {
    expect(coSubmitLabel(order({ status: "rejected" }), false, "Haley Custom Homes")).toBe("Resubmit");
    expect(coSubmitLabel(order(), true, "Haley Custom Homes")).toBe("Submit to Haley Custom Homes");
  });
});

describe("sending an order: the price that travels", () => {
  const labor = [
    { org_id: "tc", co_line_item_id: "a", line_total: 1000 },
    { org_id: "fc", co_line_item_id: "a", line_total: 400 },
  ] as COLaborEntry[];
  const materials = [{ org_id: "tc", billed_amount: 300, line_cost: 250 }] as COMaterialItem[];
  const equipment = [{ org_id: "tc", billed_amount: 120, cost: 100 }] as COEquipmentItem[];
  const base = {
    lineItems: [{ id: "a", approval_status: "pending" }] as COLineItem[],
    billableLaborEntries: labor,
    materials,
    equipment,
    hasPartialLineApproval: false,
    approvedTcBillableToGC: 1000,
    materialsTotal: 300,
    equipmentTotal: 120,
    materialsCost: 250,
    equipmentCost: 100,
  };
  it("is the Subcontractor's labor with the materials and equipment it provides", () => {
    const totals = coViewerTotals({ ...base, co: order(), orgId: "tc", matResp: "TC", eqResp: "TC" });
    expect(totals.viewerTotalToUpstream).toBe(1420);
  });
  it("leaves out what the General Contractor provides, unless the Subcontractor entered it itself", () => {
    const none = coViewerTotals({ ...base, co: order(), orgId: "tc", materials: [], equipment: [], matResp: "GC", eqResp: "GC" });
    expect(none.viewerTotalToUpstream).toBe(1000);
  });
  it("is only the Crew's own labor for a collaborating Crew", () => {
    const totals = coViewerTotals({ ...base, co: order(), orgId: "fc", matResp: "TC", eqResp: "TC" });
    expect(totals.viewerTotalToUpstream).toBe(400);
  });
});
