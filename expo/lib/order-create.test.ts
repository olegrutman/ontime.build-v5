import { expect, test } from "bun:test";

import {
  type Builder,
  addOwnWork,
  approvalChain,
  canExtract,
  chooseLocation,
  chooseSystem,
  clearSituation,
  describeError,
  documentName,
  openSituation,
  orderInput,
  packageTitle,
  pickedFixes,
  scopeWork,
  setMany,
  setRequestCrew,
  startingChoices,
  stepError,
  systemsFor,
  toggleWork,
} from "./order-create";

const situation = { id: "s1", name: "Wall out of plumb", fixes: [{ id: "f1", text: "Shim wall" }, { id: "f2", text: "Reframe wall" }] };
const builder: Builder = {
  project: { id: "p1", name: "Knowles" },
  document: "Change Order",
  abbrev: "CO",
  canCreate: true,
  blocked: null,
  company: "IMIS",
  role: "subcontractor",
  names: { generalContractor: "Haley Custom Homes", subcontractor: "IMIS", crew: "Pacifico Builders" },
  locations: [
    { id: "floor-1", label: "Main Floor", detail: "Level 1", systems: ["framing_wall", "drywall"] },
    { id: "roof", label: "Roof", detail: "Above top floor", systems: ["roofing"] },
  ],
  groups: [
    { label: "Structural / Shell", systems: [{ id: "framing_wall", label: "Wall Framing", trade: "Framing", scopes: [{ id: "fr_studs", label: "Studs", detail: "Install" }], situations: [situation] }] },
    { label: "Envelope", systems: [{ id: "roofing", label: "Roofing", trade: "Roofing", scopes: [], situations: [] }] },
    { label: "Interior Finishes", systems: [{ id: "drywall", label: "Drywall", trade: "Drywall", scopes: [], situations: [] }] },
  ],
  causeGroups: [
    { label: "Someone else changed something", note: "", causes: [{ id: "plan", label: "Plan Revision", detail: "", common: false, document: "Change Order (CO)", billable: "Yes" }] },
    { label: "Something on site went wrong", note: "", causes: [{ id: "dmg", label: "Damaged Work", detail: "", common: false, document: "Work Order (WO)", billable: "Maybe" }] },
  ],
  pricing: [{ type: "fixed", tag: "Recommended", name: "Fixed Price", detail: "" }],
  fixedNote: { title: "", detail: "" },
  recipients: [{ id: "gc", name: "Haley Custom Homes" }],
  chooseRecipient: false,
  recipientId: "gc",
  canRequestCrew: true,
  crews: [{ id: "crew", name: "Pacifico Builders" }],
  rfis: [],
  describe: { documents: [], askProviders: true, providedBy: "subcontractor", examples: [] },
  url: "",
};
const generalContractor: Builder = { ...builder, role: "general_contractor", chooseRecipient: true, recipients: [{ id: "sub", name: "IMIS" }], recipientId: "sub" };

function complete() {
  let choices = chooseLocation(builder, startingChoices(builder), "floor-1");
  choices = chooseSystem(choices, "framing_wall");
  choices = toggleWork(choices, scopeWork({ id: "fr_studs", label: "Studs" }));
  return { ...choices, causeId: "plan", pricing: "fixed" as const };
}

test("only the building parts that exist at the chosen places are offered", () => {
  expect(systemsFor(builder, ["roof"]).map((group) => group.label)).toEqual(["Envelope"]);
  expect(systemsFor(builder, ["floor-1", "roof"]).flatMap((group) => group.systems.map((system) => system.id))).toEqual(["framing_wall", "roofing", "drywall"]);
  expect(systemsFor(builder, [])).toEqual([]);
});

test("a new place replaces the last one unless several places is on", () => {
  let choices = chooseLocation(builder, startingChoices(builder), "floor-1");
  choices = chooseLocation(builder, choices, "roof");
  expect(choices.locationIds).toEqual(["roof"]);
  choices = chooseLocation(builder, setMany(choices, true), "floor-1");
  expect(choices.locationIds).toEqual(["roof", "floor-1"]);
  expect(setMany(choices, false).locationIds).toEqual(["roof"]);
});

test("moving to a place without the chosen building part clears it and its work", () => {
  const moved = chooseLocation(builder, complete(), "roof");
  expect(moved.systemId).toBeNull();
  expect(moved.work).toEqual([]);
  const stayed = chooseLocation(builder, setMany(complete(), true), "roof");
  expect(stayed.systemId).toBe("framing_wall");
  expect(stayed.work.length).toBe(1);
});

test("a different building part starts its work list again; the same one keeps it", () => {
  expect(chooseSystem(complete(), "drywall").work).toEqual([]);
  expect(chooseSystem(complete(), "framing_wall").work.length).toBe(1);
});

test("opening a situation ticks every suggested fix once and keeps later unticks", () => {
  let choices = openSituation(complete(), situation);
  expect(pickedFixes(choices, situation)).toBe(2);
  choices = toggleWork(choices, choices.work.find((item) => item.fixId === "f2")!);
  choices = openSituation(choices, situation);
  expect(pickedFixes(choices, situation)).toBe(1);
  expect(clearSituation(choices, situation).work.map((item) => item.key)).toEqual(["scope:fr_studs"]);
});

test("the person's own line is trimmed and blank ones are ignored", () => {
  expect(addOwnWork(complete(), "   ", 1).work.length).toBe(1);
  expect(addOwnWork(complete(), "  Cut in access panel ", 1).work.at(-1)).toEqual({ key: "own:1", label: "Cut in access panel", text: "Cut in access panel" });
});

test("each step asks for its own answer in the website's words", () => {
  const empty = startingChoices(builder);
  expect(stepError(builder, empty, 1)).toBe("Choose at least one location.");
  expect(stepError(builder, empty, 2)).toBe("Choose a system.");
  expect(stepError(builder, empty, 3)).toBe("Choose at least one scope item.");
  expect(stepError(builder, empty, 4)).toBe("Choose what caused the change.");
  expect(stepError(builder, empty, 5)).toBe("Choose a pricing model for every item, even when keeping Fixed Price.");
  expect(stepError(builder, complete(), 6)).toBeNull();
  expect(stepError(builder, { ...complete(), causeId: null }, 6)).toBe("Choose what caused the change.");
});

test("a General Contractor must choose the Subcontractor; others need a company above them", () => {
  const gc = { ...complete(), recipientId: startingChoices(generalContractor).recipientId };
  expect(gc.recipientId).toBeNull();
  expect(stepError(generalContractor, gc, 5)).toBe("Choose the Subcontractor who will receive this order.");
  expect(stepError({ ...builder, recipientId: null }, { ...complete(), recipientId: null }, 5)).toBe("No General Contractor is available to receive this order.");
  expect(stepError({ ...builder, role: "crew" }, { ...complete(), recipientId: null }, 5)).toBe("No Subcontractor is available to receive this Crew order.");
});

test("asking for Crew hours picks the first Crew company and needs one", () => {
  expect(setRequestCrew(builder, complete(), true).crewId).toBe("crew");
  expect(setRequestCrew(builder, setRequestCrew(builder, complete(), true), false).crewId).toBeNull();
  expect(stepError({ ...builder, crews: [] }, setRequestCrew({ ...builder, crews: [] }, complete(), true), 5)).toBe("Choose the Crew company that will provide input.");
});

test("the cause decides Change Order or Work Order, except on a Work Order project", () => {
  expect(documentName(builder, complete())).toBe("Change Order");
  expect(documentName(builder, { ...complete(), causeId: "dmg" })).toBe("Work Order");
  expect(documentName({ ...builder, abbrev: "WO", document: "Work Order" }, complete())).toBe("Work Order");
});

test("the approval chain follows who created the order", () => {
  expect(approvalChain(builder, complete()).map((step) => step.name)).toEqual(["You", "Haley Custom Homes"]);
  expect(approvalChain(builder, setRequestCrew(builder, complete(), true)).map((step) => step.name)).toEqual(["Pacifico Builders", "You", "Haley Custom Homes"]);
  expect(approvalChain(generalContractor, { ...complete(), recipientId: "sub" }).map((step) => step.name)).toEqual(["You", "IMIS", "You"]);
  expect(approvalChain({ ...builder, role: "crew", recipients: [{ id: "sub", name: "IMIS" }] }, { ...complete(), recipientId: "sub" }).map((step) => step.name)).toEqual(["You", "IMIS", "Haley Custom Homes"]);
});

test("nothing is sent until every step is answered, and only the choices that apply travel", () => {
  expect(orderInput("p1", builder, { ...complete(), pricing: null })).toBeNull();
  const sent = orderInput("p1", builder, { ...addOwnWork(openSituation(complete(), situation), "Cut in access panel", 7), notes: "  Access from garage " })!;
  expect(sent.work).toEqual([{ scopeId: "fr_studs" }, { fixId: "f1" }, { fixId: "f2" }, { text: "Cut in access panel" }]);
  expect(sent.notes).toBe("Access from garage");
  expect("recipientId" in sent).toBe(false);
  expect("crewId" in sent).toBe(false);
  expect(orderInput("p1", generalContractor, { ...complete(), recipientId: "sub" })!.recipientId).toBe("sub");
  expect(orderInput("p1", builder, setRequestCrew(builder, complete(), true))!.crewId).toBe("crew");
});

test("a description needs a few words before it is read", () => {
  expect(canExtract("  ab  ")).toBe(false);
  expect(canExtract("Move wall")).toBe(true);
});

test("the package title names the whole request, not only its first item", () => {
  expect(packageTitle([])).toBe("New change");
  expect(packageTitle([{ title: "Move wall", location: null }])).toBe("Move wall");
  expect(packageTitle([{ title: "Move wall", location: "Main floor" }, { title: "Add header", location: null }, { title: "Patch drywall", location: null }])).toBe("Main floor: Move wall (+ 2 more items)");
});

test("a described order needs a kept item, a title on each, and a company to go to", () => {
  const line = { index: 0, title: "Move wall", details: "", location: null, amount: null };
  expect(describeError([], "gc")).toBe("Keep at least one scope item, or describe the work again.");
  expect(describeError([{ ...line, title: " " }], "gc")).toBe("Give every scope item a title.");
  expect(describeError([line], null)).toContain("Choose the company this goes to.");
  expect(describeError([line], "gc")).toBeNull();
});

test("adding items to an order skips the pricing questions and sends no pricing, recipient, crew or RFI", async () => {
  const { addItemsInput, stepError, LAST_STEP } = await import("./order-create");
  const builder = { chooseRecipient: true, role: "general_contractor", recipients: [], crews: [], groups: [], locations: [], causeGroups: [] } as never;
  const choices = {
    locationIds: ["l1"],
    many: false,
    systemId: "s1",
    work: [{ key: "scope:a", label: "Joists", scopeId: "a" }, { key: "own:1", label: "Shim", text: "Shim" }],
    notes: " note ",
    causeId: "c1",
    pricing: null,
    recipientId: null,
    requestCrew: false,
    crewId: null,
    materialsNeeded: true,
    equipmentNeeded: false,
    materialsBy: "subcontractor" as const,
    equipmentBy: "subcontractor" as const,
    rfiId: "r1",
  };
  expect(stepError(builder, choices, 5)).not.toBeNull();
  expect(stepError(builder, choices, 5, true)).toBeNull();
  expect(stepError(builder, choices, LAST_STEP, true)).toBeNull();
  expect(stepError(builder, { ...choices, work: [] }, LAST_STEP, true)).toBe("Choose at least one scope item.");
  expect(addItemsInput("order-1", builder, choices)).toEqual({
    id: "order-1",
    locationIds: ["l1"],
    systemId: "s1",
    work: [{ scopeId: "a" }, { text: "Shim" }],
    notes: "note",
    causeId: "c1",
    materialsNeeded: true,
    equipmentNeeded: false,
    materialsBy: "subcontractor",
    equipmentBy: "subcontractor",
  });
  expect(addItemsInput("order-1", builder, { ...choices, causeId: null })).toBeNull();
});
