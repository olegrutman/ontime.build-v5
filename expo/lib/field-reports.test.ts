import { describe, expect, test } from "bun:test";

import { emptyItemDraft, filterFieldReports, type FieldItem, type FieldReportRow, holdProblem, itemDraftInput, itemDraftProblem, itemTone, reportDay, reportTone, restorable } from "./field-reports";

const row = (over: Partial<FieldReportRow>): FieldReportRow => ({
  id: "1", date: "2026-12-28", company: "Pacifico Builders", status: "Reviewed", title: "Siding", itemCount: 1, hours: 0, photoCount: 0, action: "Open report", yourMove: false, search: "pacifico builders 1 siding on the front wall", ...over,
});
const item = (over: Partial<FieldItem>): FieldItem => ({
  id: "i", kind: "progress", kindLabel: "Progress", description: "Framed walls", status: "draft", statusLabel: "Draft", meta: null, location: null, quantity: null, unit: null, product: null, holdReason: null, canDecide: false, canRemove: true, orderId: null, purchaseOrderId: null, ...over,
});

describe("Field Reports list", () => {
  const reports = [row({ id: "a", status: "Draft", search: "imis a framing" }), row({ id: "b", status: "Awaiting review" }), row({ id: "c" })];
  test("All reports shows every report", () => expect(filterFieldReports(reports, "All reports", "").map((r) => r.id)).toEqual(["a", "b", "c"]));
  test("a status tab keeps only that status", () => expect(filterFieldReports(reports, "Awaiting review", "").map((r) => r.id)).toEqual(["b"]));
  test("search looks through the company and item wording", () => {
    expect(filterFieldReports(reports, "All reports", "  FRONT wall ").map((r) => r.id)).toEqual(["b", "c"]);
    expect(filterFieldReports(reports, "Draft", "siding")).toEqual([]);
  });
  test("status colours: done is green, a draft is quiet, waiting is amber", () => {
    expect([reportTone("Released"), reportTone("Reviewed"), reportTone("Draft"), reportTone("Awaiting review")]).toEqual(["green", "green", "neutral", "amber"]);
    expect([itemTone("released"), itemTone("converted"), itemTone("held"), itemTone("crew_confirmed"), itemTone("draft")]).toEqual(["green", "green", "red", "amber", "neutral"]);
  });
  test("a report day is a calendar day, not shifted by a time zone", () => {
    expect(reportDay("2026-12-28")).toBe("Dec 28, 2026");
    expect(reportDay("2026-12-28", true)).toBe("Monday, Dec 28, 2026");
    expect(reportDay("2027-01-01", true)).toBe("Friday, Jan 1, 2027");
  });
});

describe("adding an update by hand", () => {
  test("a description is required", () => expect(itemDraftProblem(emptyItemDraft())).toBe("Describe the update."));
  test("hours need a number above zero", () => {
    expect(itemDraftProblem({ ...emptyItemDraft("hours"), description: "Crew of 2" })).toBe("Enter the hours worked.");
    expect(itemDraftProblem({ ...emptyItemDraft("hours"), description: "Crew of 2", quantity: "abc" })).toBe("Enter the hours as a number.");
    expect(itemDraftProblem({ ...emptyItemDraft("hours"), description: "Crew of 2", quantity: "16" })).toBeNull();
  });
  test("quantity is optional for other kinds but must be a number when typed", () => {
    expect(itemDraftProblem({ ...emptyItemDraft("blocker"), description: "Waiting on plumber" })).toBeNull();
    expect(itemDraftProblem({ ...emptyItemDraft("extra_work"), description: "Moved a wall", quantity: "-2" })).toBe("Enter the quantity as a number.");
  });
  test("blank optional fields are left out of what is sent", () => {
    expect(itemDraftInput({ kind: "hours", description: " Crew of 2 ", location: " ", quantity: " 16 ", unit: "hrs" })).toEqual({ kind: "hours", description: "Crew of 2", quantity: 16, unit: "hrs" });
  });
});

describe("removing and holding", () => {
  const kinds = [{ key: "progress" }, { key: "extra_work" }, { key: "blocker" }, { key: "hours" }];
  test("a removed hand-written item can be put back as it was", () => {
    expect(restorable(item({ kind: "hours", description: "Crew", location: "Garage", quantity: 16, unit: "hrs" }), kinds)).toEqual({ kind: "hours", description: "Crew", location: "Garage", quantity: "16", unit: "hrs" });
  });
  test("a removed material request cannot be put back", () => expect(restorable(item({ kind: "material" }), kinds)).toBeNull());
  test("holding needs a reason", () => {
    expect(holdProblem("   ")).toBe("Say why you are holding this item.");
    expect(holdProblem("Wrong area")).toBeNull();
  });
});
