import { describe, expect, it } from "vitest";

import { fieldDecisionProblem, fieldItemProblem, fieldMaterialProblem, fieldMaterialRequest, fieldPhotoProblem, fieldVoiceNoteExtension, fieldVoiceNoteProblem, fieldSortProblem, fieldSubmitBlocker } from "@/lib/api-schemas/field-reports";
import {
  buildFieldRegister,
  fieldItemMeta,
  fieldRegisterTiles,
  fieldReportColumns,
  fieldReportOpenLabel,
  fieldReportStats,
  fieldReportStatus,
  fieldReportTitle,
  isOwnFieldDraft,
} from "@/lib/fieldReportView";

const CREW = "crew-org";
const SUB = "sub-org";
const GC = "gc-org";
const report = (id: string, status: string, date = "2026-12-28") => ({ id, crew_org_id: CREW, reviewer_org_id: SUB, report_date: date, status });
const item = (id: string, reportId: string, status: string, kind = "progress", extra: Record<string, unknown> = {}) => ({
  id, report_id: reportId, crew_org_id: CREW, reviewer_org_id: SUB, kind, description: `${kind} ${id}`, status, created_at: "2026-12-28T15:00:00Z", ...extra,
});

describe("Field Reports register", () => {
  const headers = [report("r1", "submitted"), report("r2", "draft"), report("r3", "reviewed", "2026-12-27")];
  const items = [item("a", "r1", "crew_confirmed"), item("b", "r1", "released"), item("c", "r2", "draft"), item("d", "r3", "held"), item("e", "r3", "released", "hours", { quantity: 8 })];

  it("gives a report's own companies everything, drafts included", () => {
    const own = buildFieldRegister(headers, items, [SUB]);
    expect(own.reports.map((r) => r.id)).toEqual(["r2", "r1", "r3"]);
    expect(own.items).toHaveLength(5);
  });

  it("gives any other company released items only, never a draft, a waiting item or a held one", () => {
    // Row policies hide the headers from another company; it gets the released items alone.
    const other = buildFieldRegister([], items, [GC]);
    expect(other.items.map((i) => i.id)).toEqual(["b", "e"]);
    expect(other.reports.map((r) => [r.id, r.status]).sort()).toEqual([["r1", "released"], ["r3", "released"]]);
    expect(fieldReportStatus(other.reports[0]!, [GC])).toBe("Released");
  });

  it("names each status the way the reporting and reviewing companies read it", () => {
    expect(fieldReportStatus(report("x", "draft"), [CREW])).toBe("Draft");
    expect(fieldReportStatus(report("x", "submitted"), [SUB])).toBe("Awaiting review");
    expect(fieldReportStatus(report("x", "reviewed"), [SUB])).toBe("Reviewed");
  });

  it("offers Continue to the crew on its draft, Review to the reviewer with undecided items, Open otherwise", () => {
    expect(fieldReportOpenLabel(report("r2", "draft"), [], [CREW], [CREW])).toBe("Continue report");
    expect(fieldReportOpenLabel(report("r1", "submitted"), [{ status: "crew_confirmed" }], [SUB], [SUB])).toBe("Review report");
    expect(fieldReportOpenLabel(report("r1", "submitted"), [{ status: "crew_confirmed" }], [CREW], [CREW])).toBe("Open report");
    expect(fieldReportOpenLabel(report("r3", "reviewed"), [{ status: "released" }], [SUB], [SUB])).toBe("Open report");
    expect(isOwnFieldDraft(report("r2", "draft"), [SUB])).toBe(false);
  });

  it("counts today's reports, hours, released updates and the reports awaiting the viewer's review", () => {
    const { reports, items: visible } = buildFieldRegister(headers, [...items, item("f", "r1", "confirmed", "hours", { quantity: 6.5 })], [SUB]);
    const tiles = fieldRegisterTiles(reports, visible, [SUB], "2026-12-28");
    expect([tiles.reportsToday, tiles.hoursToday, tiles.releasedToday, tiles.pending.map((r) => r.id)]).toEqual([2, 6.5, 1, ["r1"]]);
    expect(fieldRegisterTiles(reports, visible, [CREW], "2026-12-28").pending).toEqual([]);
  });

  it("headlines a report with its first progress line", () => {
    expect(fieldReportTitle([{ kind: "hours", description: "8 hrs" }, { kind: "progress", description: "Framed walls" }])).toBe("Framed walls");
    expect(fieldReportTitle([{ kind: "hours", description: "8 hrs" }])).toBe("8 hrs");
    expect(fieldReportTitle([])).toBe("Field report");
  });
});

describe("Field Report page", () => {
  it("sorts items into Awaiting review, Released, and Held or ordered", () => {
    const lanes = fieldReportColumns([{ status: "crew_confirmed" }, { status: "released" }, { status: "held" }, { status: "converted" }, { status: "reviewed" }]);
    expect(lanes.map((lane) => [lane.title, lane.items.length])).toEqual([["Awaiting review", 1], ["Released", 1], ["Held or ordered", 3]]);
  });

  it("shows items waiting before blockers in the header figures", () => {
    expect(fieldReportStats([{ kind: "blocker", status: "crew_confirmed" }, { kind: "hours", status: "released", quantity: 8 }], 1).map((s) => `${s.value} ${s.label}`)).toEqual(["2 field items", "8 h reported", "1 photo", "1 awaiting review"]);
    expect(fieldReportStats([{ kind: "blocker", status: "released" }], 2).map((s) => `${s.value} ${s.label}`)).toEqual(["1 field item", "0 h reported", "2 photos", "1 blocking problem"]);
  });

  it("never shows a quantity on progress", () => {
    expect(fieldItemMeta({ kind: "progress", location: "Garage", quantity: 50, unit: "%" })).toBe("Garage");
    expect(fieldItemMeta({ kind: "hours", location: "Garage", quantity: 16, unit: "hrs" })).toBe("Garage · 16 hrs");
    expect(fieldItemMeta({ kind: "blocker" })).toBeNull();
  });
});

describe("phone Field Report saves", () => {
  it("adds only hand-written kinds, never a material request, and hours need a number", () => {
    expect(fieldItemProblem({ kind: "material", description: "2x4" })).toBe("Choose what kind of update this is.");
    expect(fieldItemProblem({ kind: "hours", description: "Crew of 2" })).toBe("Enter the hours worked.");
    expect(fieldItemProblem({ kind: "hours", description: "Crew of 2", quantity: 16 })).toBeNull();
    expect(fieldItemProblem({ kind: "blocker", description: "Waiting on plumber" })).toBeNull();
  });

  it("requires a reason to hold an item and none to release it", () => {
    expect(fieldDecisionProblem({ decision: "hold", reason: "  " })).toBe("Say why you are holding this item.");
    expect(fieldDecisionProblem({ decision: "hold", reason: "Wrong area" })).toBeNull();
    expect(fieldDecisionProblem({ decision: "release" })).toBeNull();
  });

  it("refuses to submit a report with no items and to sort an empty update", () => {
    expect(fieldSubmitBlocker(0)).toBe("Add at least one item to submit.");
    expect(fieldSubmitBlocker(1)).toBeNull();
    expect(fieldSortProblem("  ", false)).toBe("Type an update first.");
    expect(fieldSortProblem("", true)).toBeNull();
  });

  it("accepts jobsite photos up to the website's 10 MB limit and nothing that isn't a photo", () => {
    expect(fieldPhotoProblem("image/jpeg", 400_000)).toBeNull();
    expect(fieldPhotoProblem("image/png", 10 * 1024 * 1024)).toBeNull();
    expect(fieldPhotoProblem("image/jpeg", 10 * 1024 * 1024 + 1)).toBe("Each photo must be 10 MB or smaller.");
    expect(fieldPhotoProblem("application/pdf", 1000)).toBe("Choose a JPEG, PNG or WebP photo.");
    expect(fieldPhotoProblem("image/svg+xml", 1000)).toBe("Choose a JPEG, PNG or WebP photo.");
    expect(fieldPhotoProblem("image/jpeg", 0)).toBe("This photo is empty. Try another one.");
  });

  it("stores voice notes under the endings the transcriber reads and refuses anything else", () => {
    expect(fieldVoiceNoteExtension("audio/mp4")).toBe("m4a");
    expect(fieldVoiceNoteExtension("audio/x-m4a")).toBe("m4a");
    expect(fieldVoiceNoteExtension("audio/webm;codecs=opus")).toBe("webm");
    expect(fieldVoiceNoteExtension("video/mp4")).toBeNull();
    expect(fieldVoiceNoteProblem("audio/mp4", 40_000)).toBeNull();
    expect(fieldVoiceNoteProblem("audio/mp4", 200)).toBe("Nothing was recorded. Hold the phone closer and try again.");
    expect(fieldVoiceNoteProblem("text/plain", 40_000)).toBe("This recording can't be used. Record the voice note again.");
  });
});

describe("phone Field Report material requests", () => {
  it("asks for whole numbers, as catalog products are requested", () => {
    expect(fieldMaterialProblem(3)).toBeNull();
    expect(fieldMaterialProblem(1.5)).toBe("Enter the quantity as a whole number.");
    expect(fieldMaterialProblem(0)).toBe("Enter the quantity as a whole number.");
  });

  it("reopens a saved request by packages, by pieces and length, or by plain units", () => {
    expect(fieldMaterialRequest({ quantity: 150, unit: "EA", material_context: { unit_mode: "BUNDLE", bundle_count: 50, bundle_name: "Box" } })).toMatchObject({ kind: "package", count: 3, packageName: "Box", packageSize: 50, unit: "EA" });
    expect(fieldMaterialRequest({ quantity: 4, unit: "LF", material_context: { is_engineered: true, length_ft: 16, computed_lf: 64, item_notes: " headers " } })).toMatchObject({ kind: "engineered", count: 4, lengthFt: 16, unit: "LF", note: "headers" });
    expect(fieldMaterialRequest({ quantity: "7", unit: "EA", material_context: { unit_mode: "EACH" } })).toMatchObject({ kind: "each", count: 7, packageSize: null, note: null });
  });

  it("words a request's amount by its packaging, never pieces as linear feet", () => {
    expect(fieldItemMeta({ kind: "material", location: "Garage", quantity: 150, unit: "EA", material_context: { unit_mode: "BUNDLE", bundle_count: 50, bundle_name: "Box" } })).toBe("Garage · 3 × Box (50 EA) · 150 EA");
    expect(fieldItemMeta({ kind: "material", quantity: 4, unit: "LF", material_context: { is_engineered: true, length_ft: 16, computed_lf: 64 } })).toBe("4 pcs × 16 ft = 64 LF");
    expect(fieldItemMeta({ kind: "material", quantity: 20, unit: "EA" })).toBe("20 EA");
  });
});
