import { describe, expect, it } from "vitest";

import { contractorBlocker, crewBlocker, crewDecisionsError, crewEntryDetail, crewVersionLabel, decisionLabel, ownerBillingError, ownerPrice, reviewMode, sendBackBlocker, statusLabel } from "@/lib/api-schemas/orders";

const GC = "gc-org";
const SUB = "sub-org";
const CREW = "crew-org";
const order = (over: Partial<Parameters<typeof reviewMode>[0]> = {}) => ({
  status: "submitted",
  created_by_role: "TC",
  org_id: SUB,
  assigned_to_org_id: GC,
  originating_org_id: null,
  ...over,
});

describe("phone order review: whose desk an order is on", () => {
  it("lets the General Contractor approve an order another company sent it", () => {
    expect(reviewMode(order(), "GC", [GC])).toBe("contractor");
  });
  it("lets the Subcontractor approve the work of a Crew it hired", () => {
    expect(reviewMode(order({ created_by_role: "FC", org_id: CREW, assigned_to_org_id: SUB }), "TC", [SUB])).toBe("crew");
  });
  it("offers nothing to the company that sent the order, or once it is decided", () => {
    expect(reviewMode(order(), "GC", [SUB])).toBe("none");
    expect(reviewMode(order({ status: "approved" }), "GC", [GC])).toBe("none");
    expect(reviewMode(order({ status: "rejected" }), "GC", [GC])).toBe("none");
  });
  it("offers nothing on an order the reviewing company wrote itself", () => {
    expect(reviewMode(order({ org_id: GC }), "GC", [GC])).toBe("none");
  });
});

describe("phone order review: what must be done on the website", () => {
  const base = { pricingType: "fixed", nteCap: null, reason: "addition", pendingItems: 0, rejectedItems: 0, proposedTotal: 4000, itemCount: 1, mayDecideItems: true };
  it("approves a plain order from the phone", () => {
    expect(contractorBlocker(base)).toBeNull();
  });
  it("needs a maximum before a not-to-exceed order is approved", () => {
    expect(contractorBlocker({ ...base, pricingType: "nte" })).toMatch(/maximum/);
    expect(contractorBlocker({ ...base, pricingType: "nte", nteCap: 5000 })).toBeNull();
  });
  it("sends damage by others to the website, where the charged company is chosen", () => {
    expect(contractorBlocker({ ...base, reason: "damaged_by_others" })).toMatch(/website/);
  });
  it("blocks an NTE approval above the ceiling before any item decision saves", () => {
    expect(contractorBlocker({ ...base, pricingType: "nte", nteCap: 5000, proposedTotal: 5000.01, itemCount: 3, pendingItems: 3 })).toMatch(/maximum/);
    expect(contractorBlocker({ ...base, pricingType: "nte", nteCap: 5000, proposedTotal: 5000, itemCount: 3, pendingItems: 3 })).toBeNull();
  });
  it("leaves partially rejected, unfinished reviews on the website", () => {
    expect(contractorBlocker({ ...base, itemCount: 3, rejectedItems: 1, pendingItems: 2 })).toMatch(/already rejected/);
    expect(contractorBlocker({ ...base, itemCount: 3, rejectedItems: 1, pendingItems: 0 })).toBeNull();
    expect(contractorBlocker({ ...base, itemCount: 3, pendingItems: 3 })).toBeNull();
  });
  it("does not offer whole-order rejection for a multi-item contractor review", () => {
    expect(sendBackBlocker("contractor", 2)).toMatch(/website/);
    expect(sendBackBlocker("contractor", 1)).toBeNull();
    expect(sendBackBlocker("crew", 6)).toBeNull();
  });
  it("needs approval permission to decide several items", () => {
    expect(contractorBlocker({ ...base, itemCount: 3, pendingItems: 2, mayDecideItems: false })).toMatch(/permission/);
  });
  it("holds crew approval until the crew's hours are reviewed", () => {
    const crew = { crewApproved: false, mayApprove: true, crewBillableEntries: 2, hoursReviewed: false };
    expect(crewBlocker(crew)).toMatch(/hours/);
    expect(crewBlocker({ ...crew, hoursReviewed: true })).toBeNull();
    expect(crewBlocker({ ...crew, crewBillableEntries: 0 })).toBeNull();
    expect(crewBlocker({ ...crew, hoursReviewed: true, mayApprove: false })).toMatch(/permission/);
    expect(crewBlocker({ ...crew, crewApproved: true })).toBe("Crew work is approved.");
  });
  it("says where the crew's hours stand when approval has to wait", () => {
    const crew = { crewApproved: false, mayApprove: true, crewBillableEntries: 2, hoursReviewed: false };
    expect(crewBlocker({ ...crew, pendingEntries: 2, reviewHere: true })).toMatch(/below/);
    expect(crewBlocker({ ...crew, pendingEntries: 2, reviewHere: false })).toMatch(/hasn't sent/);
    expect(crewBlocker({ ...crew, pendingEntries: 0 })).toMatch(/before hour reviews existed/);
  });
});

describe("phone crew-hour review: one decision per waiting entry", () => {
  const pending = ["a", "b"];
  it("accepts a complete set, rejections with a reason", () => {
    expect(crewDecisionsError(pending, [{ entryId: "a", accept: true }, { entryId: "b", accept: false, reason: "Two hours too many" }])).toBeNull();
  });
  it("refuses a rejection without a reason the crew can read", () => {
    expect(crewDecisionsError(pending, [{ entryId: "a", accept: true }, { entryId: "b", accept: false, reason: "  " }])).toMatch(/why/);
    expect(crewDecisionsError(pending, [{ entryId: "a", accept: true }, { entryId: "b", accept: false }])).toMatch(/why/);
  });
  it("refuses a missing, extra or repeated entry", () => {
    expect(crewDecisionsError(pending, [{ entryId: "a", accept: true }])).toMatch(/changed/);
    expect(crewDecisionsError(pending, [{ entryId: "a", accept: true }, { entryId: "c", accept: true }])).toMatch(/changed/);
    expect(crewDecisionsError(pending, [{ entryId: "a", accept: true }, { entryId: "a", accept: true }])).toMatch(/once/);
  });
  it("describes an entry and its pricing version in the website's words", () => {
    expect(crewEntryDetail({ pricing_mode: "hourly", hours: 8, description: " Framing " })).toBe("8.0 hours · Framing");
    expect(crewEntryDetail({ pricing_mode: "hourly", hours: 1, description: null })).toBe("1.0 hour");
    expect(crewEntryDetail({ pricing_mode: "lump_sum", hours: null, description: null })).toBe("Lump sum");
    expect(crewVersionLabel(1, null)).toBe("Original pricing");
    expect(crewVersionLabel(2, "update")).toBe("Updated pricing · version 2");
    expect(crewVersionLabel(3, "revision")).toBe("Revised pricing · version 3");
  });
});

describe("phone order review: billing the owner", () => {
  it("needs an answer, and a markup when the owner is billed", () => {
    expect(ownerBillingError({})).toMatch(/owner/);
    expect(ownerBillingError({ billOwner: true })).toMatch(/markup/);
    expect(ownerBillingError({ billOwner: true, ownerMarkupPercent: 0 })).toBeNull();
    expect(ownerBillingError({ billOwner: false })).toBeNull();
  });
  it("adds the markup to the approved price to the cent", () => {
    expect(ownerPrice(4850, 15)).toBe(5577.5);
  });
  it("never shows a status or decision code", () => {
    expect(statusLabel("work_in_progress")).toBe("Work in progress");
    expect(statusLabel("something_new")).toBe("Other");
    expect(decisionLabel("approved")).toBe("Accepted");
    expect(decisionLabel("pending")).toBeNull();
  });
});
