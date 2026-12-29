import type { AddOrderItemsInput, CreateDescribedOrderInput, CreateOrderInput, GetOrderBuilderOutput, GetOrderDraftOutput } from "./api.gen";

export type Builder = GetOrderBuilderOutput;
export type BuilderSystem = Builder["groups"][number]["systems"][number];
export type Pricing = CreateOrderInput["pricing"];
export type Provider = NonNullable<CreateOrderInput["materialsBy"]>;
export type DocumentKind = CreateDescribedOrderInput["document"];

/** One thing to do, in the order it was picked: a single item, a situation's suggested fix, or the person's own line. */
export type Work = { key: string; label: string; scopeId?: string; fixId?: string; text?: string; situation?: string };

/** What the person has chosen so far in the step-by-step builder. */
export interface BuilderChoices {
  locationIds: string[];
  many: boolean;
  systemId: string | null;
  work: Work[];
  notes: string;
  causeId: string | null;
  pricing: Pricing | null;
  recipientId: string | null;
  requestCrew: boolean;
  crewId: string | null;
  materialsNeeded: boolean;
  equipmentNeeded: boolean;
  materialsBy: Provider;
  equipmentBy: Provider;
  rfiId: string | null;
}

export const STEPS = ["Where", "Building part", "Problem & work", "Cause", "Pricing", "Review"] as const;
export const LAST_STEP = STEPS.length;

/** A General Contractor chooses who receives the order; everyone else sends to the company that hired them. */
export function startingChoices(builder: Builder): BuilderChoices {
  return {
    locationIds: [],
    many: false,
    systemId: null,
    work: [],
    notes: "",
    causeId: null,
    pricing: null,
    recipientId: builder.chooseRecipient ? null : builder.recipientId,
    requestCrew: false,
    crewId: null,
    materialsNeeded: false,
    equipmentNeeded: false,
    materialsBy: "subcontractor",
    equipmentBy: "subcontractor",
    rfiId: null,
  };
}

export const isPricing = (value: string): value is Pricing => value === "fixed" || value === "tm" || value === "nte";
export const isProvider = (value: string): value is Provider => value === "general_contractor" || value === "subcontractor";
export const isDocument = (value: string): value is DocumentKind => value === "CO" || value === "WO";

/** The building parts that exist at the chosen places, in the website's groups; a group with nothing left is dropped. */
export function systemsFor(builder: Builder, locationIds: string[]): Builder["groups"] {
  const allowed = new Set(builder.locations.filter((place) => locationIds.includes(place.id)).flatMap((place) => place.systems));
  return builder.groups
    .map((group) => ({ ...group, systems: group.systems.filter((system) => allowed.has(system.id)) }))
    .filter((group) => group.systems.length > 0);
}

export function findSystem(builder: Builder, systemId: string | null): BuilderSystem | null {
  if (!systemId) return null;
  for (const group of builder.groups) {
    const found = group.systems.find((system) => system.id === systemId);
    if (found) return found;
  }
  return null;
}

/**
 * Choosing where the work is. One place replaces the last unless "several places" is on. A building part that no
 * longer exists at the new places is cleared with the work picked for it, as on the website.
 */
export function chooseLocation(builder: Builder, choices: BuilderChoices, id: string): BuilderChoices {
  const has = choices.locationIds.includes(id);
  const locationIds = choices.many ? (has ? choices.locationIds.filter((entry) => entry !== id) : [...choices.locationIds, id]) : [id];
  const keep = !!choices.systemId && systemsFor(builder, locationIds).some((group) => group.systems.some((system) => system.id === choices.systemId));
  return keep ? { ...choices, locationIds } : { ...choices, locationIds, systemId: null, work: [], notes: "" };
}

export function setMany(choices: BuilderChoices, many: boolean): BuilderChoices {
  return { ...choices, many, locationIds: many ? choices.locationIds : choices.locationIds.slice(0, 1) };
}

/** A different building part starts its work list again. */
export function chooseSystem(choices: BuilderChoices, systemId: string): BuilderChoices {
  return choices.systemId === systemId ? choices : { ...choices, systemId, work: [], notes: "" };
}

export function toggleWork(choices: BuilderChoices, entry: Work): BuilderChoices {
  const has = choices.work.some((item) => item.key === entry.key);
  return { ...choices, work: has ? choices.work.filter((item) => item.key !== entry.key) : [...choices.work, entry] };
}

const fixKey = (id: string) => `fix:${id}`;
export const scopeWork = (scope: { id: string; label: string }): Work => ({ key: `scope:${scope.id}`, label: scope.label, scopeId: scope.id });
export const fixWork = (fix: { id: string; text: string }, situation: string): Work => ({ key: fixKey(fix.id), label: fix.text, fixId: fix.id, situation });

/** Opening a situation for the first time ticks every suggested fix; reopening keeps the person's own ticks. */
export function openSituation(choices: BuilderChoices, situation: BuilderSystem["situations"][number]): BuilderChoices {
  if (situation.fixes.some((fix) => choices.work.some((item) => item.key === fixKey(fix.id)))) return choices;
  return { ...choices, work: [...choices.work, ...situation.fixes.map((fix) => fixWork(fix, situation.name))] };
}

export function clearSituation(choices: BuilderChoices, situation: BuilderSystem["situations"][number]): BuilderChoices {
  const keys = new Set(situation.fixes.map((fix) => fixKey(fix.id)));
  return { ...choices, work: choices.work.filter((item) => !keys.has(item.key)) };
}

export function pickedFixes(choices: BuilderChoices, situation: BuilderSystem["situations"][number]): number {
  return situation.fixes.filter((fix) => choices.work.some((item) => item.key === fixKey(fix.id))).length;
}

export function addOwnWork(choices: BuilderChoices, text: string, stamp: number): BuilderChoices {
  const line = text.trim().slice(0, 120);
  return line ? { ...choices, work: [...choices.work, { key: `own:${stamp}`, label: line, text: line }] } : choices;
}

/** Turning Crew hours on picks the first Crew company; turning it off forgets the choice. */
export function setRequestCrew(builder: Builder, choices: BuilderChoices, on: boolean): BuilderChoices {
  return { ...choices, requestCrew: on, crewId: on ? (choices.crewId ?? builder.crews[0]?.id ?? null) : null };
}

/** Why the builder can't move past a step, in the website's own words; null when it can. */
export function stepError(builder: Builder, choices: BuilderChoices, step: number, adding = false): string | null {
  if (step === 1) return choices.locationIds.length === 0 ? "Choose at least one location." : null;
  if (step === 2) return !choices.systemId ? "Choose a system." : null;
  if (step === 3) return choices.work.length === 0 ? "Choose at least one scope item." : null;
  if (step === 4) return !choices.causeId ? "Choose what caused the change." : null;
  if (step === 5) {
    // Items added to an order take its pricing model and recipient.
    if (adding) return null;
    if (!choices.pricing) return "Choose a pricing model for every item, even when keeping Fixed Price.";
    if (builder.chooseRecipient && !choices.recipientId) return "Choose the Subcontractor who will receive this order.";
    if (!builder.chooseRecipient && !choices.recipientId) {
      return builder.role === "crew" ? "No Subcontractor is available to receive this Crew order." : "No General Contractor is available to receive this order.";
    }
    if (choices.requestCrew && !choices.crewId) return "Choose the Crew company that will provide input.";
    return null;
  }
  for (let earlier = 1; earlier < LAST_STEP; earlier += 1) {
    const problem = stepError(builder, choices, earlier, adding);
    if (problem) return problem;
  }
  return null;
}

export function findCause(builder: Builder, causeId: string | null) {
  if (!causeId) return null;
  for (const group of builder.causeGroups) {
    const found = group.causes.find((cause) => cause.id === causeId);
    if (found) return found;
  }
  return null;
}

/** "Change Order" or "Work Order": a remodel project only has Work Orders, otherwise the cause decides. */
export function documentName(builder: Builder, choices: BuilderChoices): string {
  if (builder.abbrev === "WO") return builder.document;
  const cause = findCause(builder, choices.causeId);
  if (!cause) return builder.document;
  return cause.document.startsWith("Work Order") ? "Work Order" : "Change Order";
}

export interface ChainStep {
  name: string;
  does: string;
  you: boolean;
}

/** Who the order passes through before it is contracted, as the website's Approval Chain shows it. */
export function approvalChain(builder: Builder, choices: BuilderChoices): ChainStep[] {
  const recipient = builder.recipients.find((entry) => entry.id === choices.recipientId)?.name;
  const crew = builder.crews.find((entry) => entry.id === choices.crewId)?.name ?? builder.names.crew;
  const crewStep: ChainStep[] = choices.requestCrew ? [{ name: crew, does: "Logs & submits input", you: false }] : [];
  if (builder.role === "general_contractor") {
    return [
      { name: "You", does: "Create the order", you: true },
      ...crewStep,
      { name: recipient ?? builder.names.subcontractor, does: "Reviews, prices & submits", you: false },
      { name: "You", does: "Approve", you: true },
    ];
  }
  if (builder.role === "subcontractor") {
    return [...crewStep, { name: "You", does: "Review, price & submit", you: true }, { name: recipient ?? builder.names.generalContractor, does: "Approves", you: false }];
  }
  return [
    { name: "You", does: "Create & submit work", you: true },
    { name: recipient ?? builder.names.subcontractor, does: "Reviews, prices & submits", you: false },
    { name: builder.names.generalContractor, does: "Approves", you: false },
  ];
}

export const providerName = (builder: Builder, provider: Provider) => (provider === "general_contractor" ? builder.names.generalContractor : builder.names.subcontractor);

/** What the builder sends to create the order; only the choices that apply travel. */
export function orderInput(projectId: string, builder: Builder, choices: BuilderChoices): CreateOrderInput | null {
  if (stepError(builder, choices, LAST_STEP) || !choices.systemId || !choices.causeId || !choices.pricing) return null;
  const notes = choices.notes.trim();
  return {
    id: projectId,
    locationIds: choices.locationIds,
    systemId: choices.systemId,
    work: choices.work.map((item) => (item.scopeId ? { scopeId: item.scopeId } : item.fixId ? { fixId: item.fixId } : { text: item.text ?? item.label })),
    ...(notes ? { notes } : {}),
    causeId: choices.causeId,
    pricing: choices.pricing,
    materialsNeeded: choices.materialsNeeded,
    equipmentNeeded: choices.equipmentNeeded,
    materialsBy: choices.materialsBy,
    equipmentBy: choices.equipmentBy,
    ...(builder.chooseRecipient && choices.recipientId ? { recipientId: choices.recipientId } : {}),
    ...(choices.requestCrew && choices.crewId ? { crewId: choices.crewId } : {}),
    ...(choices.rfiId ? { rfiId: choices.rfiId } : {}),
  };
}

/** What the builder sends to add items to an order that already exists. */
export function addItemsInput(orderId: string, builder: Builder, choices: BuilderChoices): AddOrderItemsInput | null {
  if (stepError(builder, choices, LAST_STEP, true) || !choices.systemId || !choices.causeId) return null;
  const notes = choices.notes.trim();
  return {
    id: orderId,
    locationIds: choices.locationIds,
    systemId: choices.systemId,
    work: choices.work.map((item) => (item.scopeId ? { scopeId: item.scopeId } : item.fixId ? { fixId: item.fixId } : { text: item.text ?? item.label })),
    ...(notes ? { notes } : {}),
    causeId: choices.causeId,
    materialsNeeded: choices.materialsNeeded,
    equipmentNeeded: choices.equipmentNeeded,
    materialsBy: choices.materialsBy,
    equipmentBy: choices.equipmentBy,
  };
}

// ─── Describe the work ───────────────────────────────────────────────────────────────────────────────────────────

export type DraftLine = GetOrderDraftOutput["lines"][number];

/** The description needs a few words before it can be read. */
export const canExtract = (text: string) => text.trim().length >= 5;

/** The website's fallback name for the whole package, so the order is never named after only its first item. */
export function packageTitle(lines: { title: string; location: string | null }[]): string {
  const titles = lines.map((line) => line.title.trim()).filter(Boolean);
  const first = titles[0];
  if (!first) return "New change";
  if (titles.length === 1) return first.slice(0, 80);
  const more = titles.length - 1;
  const place = lines.find((line) => line.location?.trim())?.location?.trim();
  return `${place ? `${place}: ${first}` : first} (+ ${more} more ${more === 1 ? "item" : "items"})`.slice(0, 100);
}

/** Why the described order can't be created yet; null when it can. */
export function describeError(lines: DraftLine[], recipientId: string | null): string | null {
  if (lines.length === 0) return "Keep at least one scope item, or describe the work again.";
  if (lines.some((line) => !line.title.trim())) return "Give every scope item a title.";
  if (!recipientId) return "Choose the company this goes to. If the list is empty, ask your project admin to confirm who hired you on this project.";
  return null;
}
