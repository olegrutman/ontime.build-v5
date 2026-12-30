import { describe, expect, test } from "bun:test";

import { clock, convertQuestion, emptyItemDraft, filterFieldReports, type FieldItem, type FieldReportRow, holdProblem, itemDraftInput, itemDraftProblem, itemTone, materialAddInput, materialEdit, materialSession, materialUpdateInput, needsProduct, PHOTO_ATTEMPTS, PHOTO_MAX_CHARS, photoBatchResult, photoProgress, photoResize, receiptAction, receiptAmount, receiptText, recordingProblem, recordingText, reportDay, reportTone, restorable } from "./field-reports";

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

describe("field report photos", () => {
  test("a large photo shrinks to a 1600px long edge, a small one is left alone", () => {
    expect(photoResize(4032, 3024)).toEqual({ width: 1600 });
    expect(photoResize(3024, 4032)).toEqual({ height: 1600 });
    expect(photoResize(1600, 1200)).toBeNull();
    expect(photoResize(0, 0)).toEqual({ width: 1600 });
    expect(photoResize(1600, 1200, 1280)).toEqual({ width: 1280 });
  });

  test("each retry is smaller, and the ceiling stays under the 1 MB request limit", () => {
    expect(PHOTO_ATTEMPTS.map((attempt) => attempt.edge)).toEqual([1600, 1280, 1024, 800]);
    expect(PHOTO_MAX_CHARS).toBeLessThan(1_000_000);
  });

  test("progress counts the photo being sent", () => {
    expect(photoProgress(0, 1)).toBe("Adding the photo…");
    expect(photoProgress(1, 5)).toBe("Adding photo 2 of 5…");
  });

  test("a finished batch says what was added and what was not", () => {
    expect(photoBatchResult(3, 0)).toEqual({ toast: "3 photos added", problem: null });
    expect(photoBatchResult(1, 2)).toEqual({ toast: "1 photo added", problem: "2 photos weren't added. Check your connection and try again." });
    expect(photoBatchResult(0, 1)).toEqual({ toast: null, problem: "1 photo wasn't added. Check your connection and try again." });
  });
});

describe("field report voice notes", () => {
  test("times read as minutes and seconds", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(65.9)).toBe("1:05");
    expect(clock(Number.NaN)).toBe("0:00");
    expect(recordingText(42)).toBe("Recording 0:42 of 3:00");
    expect(recordingText(500)).toBe("Recording 3:00 of 3:00");
  });

  test("an empty or oversized recording is not sent", () => {
    expect(recordingProblem("")).toBe("Nothing was recorded. Try again.");
    expect(recordingProblem("a".repeat(900_001))).toBe("This voice note is too long to send. Record a shorter one, up to 3 minutes.");
    expect(recordingProblem("a".repeat(5000))).toBeNull();
  });
});

describe("Field Report material requests", () => {
  const quantity = { byPackage: true, count: 3, lengthFt: 12, note: " north wall " };
  test("a packaged product is requested in whole packages, with its note and place", () => {
    expect(materialAddInput({ id: "p", engineered: false, packageSize: 50 }, quantity, " Level 2 ", null)).toEqual({ catalogItemId: "p", count: 3, byPackage: true, note: "north wall", location: "Level 2" });
  });
  test("engineered lumber sends pieces and length, and a written item it replaces", () => {
    expect(materialAddInput({ id: "p", engineered: true, packageSize: null }, { byPackage: false, count: 4, lengthFt: 16, note: "" }, "", "old")).toEqual({ catalogItemId: "p", count: 4, lengthFt: 16, replaceItemId: "old" });
  });
  test("only a written material item on the draft still needs its product", () => {
    expect(needsProduct(item({ kind: "material" }))).toBe(true);
    expect(needsProduct(item({ kind: "material", product: "SKU 1" }))).toBe(false);
    expect(needsProduct(item({ kind: "material", canRemove: false }))).toBe(false);
    expect(needsProduct(item({ kind: "progress" }))).toBe(false);
  });
  test("a saved request reopens with its packaging and count", () => {
    const edit = materialEdit(item({ kind: "material", location: "Garage", request: { kind: "package", count: 3, lengthFt: null, packageName: "Box", packageSize: 50, unit: "EA", note: null } }));
    expect(edit).toEqual({ product: { packageName: "Box", packageSize: 50, engineered: false, unit: "EA" }, quantity: { byPackage: true, count: 3, lengthFt: 12, note: "" }, location: "Garage" });
    expect(materialEdit(item({ kind: "material" }))).toBeNull();
  });
  test("a cleared note or place is sent empty, so it is cleared", () => {
    expect(materialUpdateInput(false, { byPackage: true, count: 4, lengthFt: 12, note: " " }, "")).toEqual({ count: 4, note: "", location: "" });
    expect(materialUpdateInput(true, { byPackage: false, count: 5, lengthFt: 20, note: "x" }, "Deck")).toEqual({ count: 5, lengthFt: 20, note: "x", location: "Deck" });
  });
  test("the catalog opens on the first catalog, tied to the report", () => {
    const session = materialSession({ id: "r", projectId: "p" }, [{ id: "s1", name: "Supplier" }, { id: "s2", name: "Ontime Master Catalog" }], "old");
    expect(session.draft.supplierId).toBe("s1");
    expect(session.field).toEqual({ reportId: "r", replaceItemId: "old" });
    expect(session.suppliers.every((entry) => !entry.hasEstimate)).toBe(true);
  });
});

describe("Field Report delivery confirmation", () => {
  const receipt = { canConfirm: true, unit: "pcs", quantity: null, at: null, suggested: 12 };
  test("nothing is shown as received until an amount is recorded", () => {
    expect(receiptText(receipt)).toBeNull();
    expect(receiptAction(receipt)).toBe("Confirm delivery");
  });
  test("a recorded amount reads with its unit and day, and can be changed", () => {
    const saved = { ...receipt, quantity: 10, at: new Date(2026, 11, 29, 9).toISOString() };
    expect(receiptText(saved)).toBe("Received 10 pcs on site · Dec 29, 2026");
    expect(receiptText({ ...saved, at: null })).toBe("Received 10 pcs on site");
    expect(receiptAction(saved)).toBe("Change received amount");
  });
  test("only an amount above zero can be saved", () => {
    expect(receiptAmount(" 12 ")).toBe(12);
    expect(receiptAmount("2,5")).toBe(2.5);
    expect(receiptAmount("0")).toBeNull();
    expect(receiptAmount("")).toBeNull();
    expect(receiptAmount("-3")).toBeNull();
    expect(receiptAmount("ten")).toBeNull();
  });
  test("turning an item into an order says what it creates before it does", () => {
    expect(convertQuestion("work_order")).toContain("draft work order");
    expect(convertQuestion("material_order")).toContain("Nothing is sent to the supplier yet");
  });
});
