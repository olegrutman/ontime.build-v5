import { describe, expect, it } from "vitest";

import { buildLineRowsFromItem } from "@/components/change-orders/picker-v3/buildLineRows";
import { pickerStepError } from "@/components/change-orders/picker-v3/pickerFlow";
import { REVIEW_STEP, initialPickerState, itemScenarioNames, type PickerState } from "@/components/change-orders/picker-v3/types";
import { pickerReducer } from "@/components/change-orders/picker-v3/usePickerState";
import {
  type BuilderLibrary,
  builderCatalog,
  builderCauses,
  createBlocker,
  describedLines,
  draftView,
  pickerItemFromChoices,
} from "@/lib/api-schemas/order-create";
import { scenarioLineKey } from "@/lib/scenarioSystems";

const lib: BuilderLibrary = {
  scope: { floors: 2, roof_type: "Gable", has_garage: true },
  projectType: "single_family",
  scenarios: [
    { id: "s-wall", name: "Wall out of plumb", system_tag: "Walls", project_types: null, problem_tags: null },
    { id: "s-stair", name: "Stair rise wrong", system_tag: "Stairs", project_types: null, problem_tags: null },
  ],
  lines: [
    { id: "11111111-1111-4111-8111-111111111111", scenario_id: "s-wall", description: "Shim wall" },
    { id: "22222222-2222-4222-8222-222222222222", scenario_id: "s-stair", description: "Recut stringers" },
  ],
};
const base = {
  locationIds: ["floor-1"],
  systemId: "framing_wall",
  work: [{ scopeId: "fr_header" }, { fixId: "11111111-1111-4111-8111-111111111111" }, { text: "Cut in access panel" }],
  notes: " Access from garage ",
  causeId: "plan",
  pricing: "tm" as const,
  materialsNeeded: true,
  equipmentNeeded: false,
  materialsBy: "general_contractor" as const,
};

describe("who may start an order on the phone", () => {
  it("offers creation to a General Contractor, Subcontractor or Crew company whose account may create orders", () => {
    expect(createBlocker("TC", "TC_PM", false, null)).toBeNull();
    expect(createBlocker("FC", "FC_PM", false, null)).toBeNull();
    expect(createBlocker("GC", "FS", true, null)).toBeNull();
  });
  it("refuses a Supplier, a company not on the project, and an account without the permission", () => {
    expect(createBlocker("SUPPLIER", "SUPPLIER", true, null)).toContain("does not have access");
    expect(createBlocker(null, "TC_PM", true, null)).toContain("does not have access");
    expect(createBlocker("TC", "FS", false, null)).toContain("permission");
    expect(createBlocker("TC", "TC_PM", false, { can_create_work_orders: false } as never)).toContain("permission");
    expect(createBlocker("TC", "FS", false, { can_create_work_orders: true } as never)).toBeNull();
  });
});

describe("what the phone's builder offers", () => {
  const catalog = builderCatalog(lib);
  it("lists the project's own places, each with only the building parts that exist there", () => {
    expect(catalog.locations.map((place) => place.label)).toEqual(["Site", "Foundation", "Main Floor", "Second Floor", "Attic", "Roof", "Exterior Walls", "Exterior Zone", "Garage"]);
    const roof = catalog.locations.find((place) => place.id === "roof")!;
    expect(roof.systems).toEqual(["framing_roof", "sheathing", "roofing", "insulation"]);
    expect(catalog.locations.find((place) => place.id === "site")!.systems).not.toContain("framing_wall");
  });
  it("places each situation only under its own building part", () => {
    const systems = catalog.groups.flatMap((group) => group.systems);
    expect(systems.find((system) => system.id === "framing_wall")!.situations.map((s) => s.name)).toEqual(["Wall out of plumb"]);
    expect(systems.find((system) => system.id === "stairs")!.situations[0]!.fixes).toEqual([{ id: "22222222-2222-4222-8222-222222222222", text: "Recut stringers" }]);
    expect(systems.find((system) => system.id === "drywall")!.situations).toEqual([]);
  });
  it("names every cause's document in words", () => {
    const causes = builderCauses().flatMap((group) => group.causes);
    expect(causes.find((cause) => cause.id === "plan")).toMatchObject({ label: "Plan Revision", document: "Change Order (CO)", billable: "Yes" });
    expect(causes.find((cause) => cause.id === "dmg")).toMatchObject({ document: "Work Order (WO)", billable: "Maybe" });
  });
});

describe("an order built on the phone saves what the website's builder saves", () => {
  it("produces the same scope lines, title source and cause as the same picks on the website", () => {
    let web: PickerState = initialPickerState("TC");
    for (const action of [
      { type: "SET_LOCATION", locations: ["Main Floor"], locationTypes: ["interior-floor"] },
      { type: "SET_SYSTEM", systemId: "framing_wall", systemName: "Wall Framing" },
      { type: "TOGGLE_WORK_TYPE", workTypeId: "fr_header", workTypeName: "Header" },
      { type: "TOGGLE_WORK_TYPE", workTypeId: scenarioLineKey("11111111-1111-4111-8111-111111111111"), workTypeName: "Shim wall", scenarioName: "Wall out of plumb" },
      { type: "TOGGLE_WORK_TYPE", workTypeId: "custom:0", workTypeName: "Cut in access panel" },
      { type: "SET_NARRATIVE", narrative: "Access from garage" },
      { type: "SET_CAUSE", causeId: "plan", causeName: "Plan Revision", docType: "CO", billable: "yes", reason: "design_change" },
      { type: "SET_PRICING", pricingType: "tm", pricingName: "Time & Materials" },
      { type: "SET_MATERIALS_NEEDED", value: true },
      { type: "SET_MATERIAL_RESPONSIBLE", value: "GC" },
    ] as const) {
      web = pickerReducer(web, action as never);
    }
    const built = pickerItemFromChoices(base, lib);
    if ("error" in built) throw new Error(built.error);
    expect(buildLineRowsFromItem(built.item, 1, 0)).toEqual(buildLineRowsFromItem(web.items[0]!, 1, 0));
    expect(itemScenarioNames(built.item)).toEqual(["Wall out of plumb"]);
    expect(built.item).toMatchObject({
      causeName: "Plan Revision",
      docType: "CO",
      reason: "design_change",
      pricingType: "tm",
      pricingConfirmed: true,
      materialsNeeded: true,
      materialResponsible: "GC",
      equipmentResponsible: "TC",
    });
    const state: PickerState = { ...initialPickerState("TC"), items: [built.item], step: REVIEW_STEP };
    expect(pickerStepError(state, REVIEW_STEP, true)).toBeNull();
    expect(pickerStepError(state, REVIEW_STEP, false)).toBe("No General Contractor is available to receive this order.");
  });

  it("writes one line per item per place when several places are chosen", () => {
    const built = pickerItemFromChoices({ ...base, locationIds: ["floor-1", "floor-2"], work: [{ scopeId: "fr_header" }] }, lib);
    if ("error" in built) throw new Error(built.error);
    expect(buildLineRowsFromItem(built.item, 1, 0).map((row) => row.item_name)).toEqual(["Labor — Header — Main Floor", "Labor — Header — Second Floor"]);
  });

  it("takes names from the catalog and refuses picks the builder would never offer", () => {
    const refuse = (patch: object) => {
      const result = pickerItemFromChoices({ ...base, ...patch }, lib);
      return "error" in result ? result.error : null;
    };
    expect(refuse({ locationIds: ["moon"] })).toContain("location");
    expect(refuse({ locationIds: ["site"] })).toContain("isn't offered at the location");
    expect(refuse({ work: [{ scopeId: "rf_shingles" }] })).toContain("isn't offered for that part");
    expect(refuse({ work: [{ fixId: "22222222-2222-4222-8222-222222222222" }] })).toContain("suggested fixes");
    expect(refuse({ work: [{ scopeId: "fr_header", text: "Also this" }] })).toBe("Choose at least one scope item.");
    expect(refuse({ causeId: "nope" })).toBe("Choose what caused the change.");
  });
});

describe("a described change on the phone", () => {
  const row = {
    id: "33333333-3333-4333-8333-333333333333",
    project_id: "44444444-4444-4444-8444-444444444444",
    status: "succeeded",
    output_json: {
      package_title: "Kitchen — wall move",
      lines: [
        { title: "Move wall", problem: "Move the kitchen wall 2 ft east.", location_hint: "Main floor", qty: 12, unit: "LF", group_key: "a" },
        { title: "Patch drywall", problem: "Patch drywall at the old wall line.", qty: null, unit: null },
      ],
    },
    finalized_co_id: null as string | null,
  };
  it("is working, ready, failed or used", () => {
    expect(draftView({ ...row, status: "pending" })).toMatchObject({ status: "working", lines: [] });
    expect(draftView({ ...row, status: "failed" }).status).toBe("failed");
    expect(draftView({ ...row, finalized_co_id: "55555555-5555-4555-8555-555555555555" })).toMatchObject({ status: "used", orderId: "55555555-5555-4555-8555-555555555555" });
    expect(draftView(row)).toMatchObject({
      status: "ready",
      title: "Kitchen — wall move",
      lines: [
        { index: 0, title: "Move wall", location: "Main floor", amount: "12 LF" },
        { index: 1, title: "Patch drywall", location: null, amount: null },
      ],
    });
  });
  it("keeps the draft's own quantity, unit and place and takes only the edits", () => {
    const kept = describedLines(row, [{ index: 0, title: "Move kitchen wall", details: "Move it 2 ft east." }]);
    expect("lines" in kept && kept.lines).toMatchObject([{ title: "Move kitchen wall", problem: "Move it 2 ft east.", qty: 12, unit: "LF", location_hint: "Main floor", group_key: "a" }]);
  });
  it("refuses a line the draft never had, or the same line twice", () => {
    expect(describedLines(row, [{ index: 5, title: "x", details: "" }])).toHaveProperty("error");
    expect(describedLines(row, [{ index: 0, title: "x", details: "" }, { index: 0, title: "y", details: "" }])).toHaveProperty("error");
  });
});
