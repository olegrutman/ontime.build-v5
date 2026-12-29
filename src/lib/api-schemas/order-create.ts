import { z } from "zod/v4";

import { CAUSES } from "@/components/change-orders/picker-v3/causes";
import { SCOPES, SYSTEMS } from "@/components/change-orders/picker-v3/catalog";
import { allowedSystemIdsForItem, blankItem, type PickerItem } from "@/components/change-orders/picker-v3/types";
import { SYSTEM_GROUPS, buildLocations } from "@/lib/coBuilderCatalog";
import { linesFromIntake } from "@/lib/coIntake";
import { BUILDER_PRICING_OPTIONS } from "@/lib/pricingTypeChoice";
import { scenarioLineKey, scenariosForSystem, type ScenarioSummary } from "@/lib/scenarioSystems";
import { getEffectivePermissions, type AppRole, type MemberPermissions } from "@/types/organization";

// ─── What the phone's two creation screens are drawn from ────────────────────────────────────────────────────────

const BuilderSystem = z.object({
  id: z.string(),
  label: z.string(),
  trade: z.string(),
  // Single items of work for this building part, with the kinds of work each covers ("Install · Replace").
  scopes: z.array(z.object({ id: z.string(), label: z.string(), detail: z.string() })),
  // Common job-site situations for this part; choosing one ticks its suggested fixes.
  situations: z.array(z.object({ id: z.string(), name: z.string(), fixes: z.array(z.object({ id: z.uuid(), text: z.string() })) })),
});

export const OrderBuilder = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  // "Change Order" or "Work Order" for this project, and its short form.
  document: z.string(),
  abbrev: z.string(),
  // False when the person's company or account may not create orders here; `blocked` says why.
  canCreate: z.boolean(),
  blocked: z.string().nullable(),
  company: z.string(),
  role: z.enum(["general_contractor", "subcontractor", "crew"]),
  // Each role by its company's name when one company holds it on the project, otherwise in full words.
  names: z.object({ generalContractor: z.string(), subcontractor: z.string(), crew: z.string() }),
  // Where the work can be on this building; each place lists the building parts that exist there.
  locations: z.array(z.object({ id: z.string(), label: z.string(), detail: z.string(), systems: z.array(z.string()) })),
  groups: z.array(z.object({ label: z.string(), systems: z.array(BuilderSystem) })),
  causeGroups: z.array(
    z.object({
      label: z.string(),
      note: z.string(),
      causes: z.array(z.object({ id: z.string(), label: z.string(), detail: z.string(), common: z.boolean(), document: z.string(), billable: z.string() })),
    }),
  ),
  // The pricing models; `type` is sent back as the choice.
  pricing: z.array(z.object({ type: z.string(), tag: z.string(), name: z.string(), detail: z.string() })),
  fixedNote: z.object({ title: z.string(), detail: z.string() }),
  // Who the order can go to. A General Contractor chooses one; everyone else sends to the company that hired them.
  recipients: z.array(z.object({ id: z.uuid(), name: z.string() })),
  chooseRecipient: z.boolean(),
  recipientId: z.uuid().nullable(),
  // Crew companies whose hours can be requested before pricing.
  canRequestCrew: z.boolean(),
  crews: z.array(z.object({ id: z.uuid(), name: z.string() })),
  rfis: z.array(z.object({ id: z.uuid(), label: z.string() })),
  describe: z.object({
    // "CO" and/or "WO"; `value` is sent back as the choice.
    documents: z.array(z.object({ value: z.string(), name: z.string(), detail: z.string(), suggested: z.boolean() })),
    // Whether to ask who provides materials and equipment, and the project contract's default answer.
    askProviders: z.boolean(),
    providedBy: z.string(),
    examples: z.array(z.string()),
  }),
  url: z.string(),
});

const Provider = z.enum(["general_contractor", "subcontractor"]);
const Pricing = z.enum(["fixed", "tm", "nte"]);

export const BuiltOrderInput = z.object({
  id: z.string(),
  locationIds: z.array(z.string().max(40)).min(1).max(20),
  systemId: z.string().max(40),
  // In the order they were picked; each entry is a single item, a situation's fix, or the person's own line.
  work: z
    .array(z.object({ scopeId: z.string().max(40).optional(), fixId: z.uuid().optional(), text: z.string().trim().min(1).max(120).optional() }))
    .min(1)
    .max(40),
  notes: z.string().max(2000).optional(),
  causeId: z.string().max(40),
  pricing: Pricing,
  materialsNeeded: z.boolean(),
  equipmentNeeded: z.boolean(),
  materialsBy: Provider.optional(),
  equipmentBy: Provider.optional(),
  recipientId: z.uuid().optional(),
  crewId: z.uuid().optional(),
  rfiId: z.uuid().optional(),
});

/** More scope items for an order that already exists: the builder's choices without pricing, recipient, crew or RFI, which the order already has. */
export const AddOrderItemsInput = BuiltOrderInput.omit({ pricing: true, recipientId: true, crewId: true, rfiId: true });

export const CreatedOrder = z.object({ id: z.uuid(), number: z.string().nullable(), document: z.string() });

export const StartOrderDraftInput = z.object({ id: z.string(), text: z.string().trim().min(5).max(8000) });
export const StartedOrderDraft = z.object({ draftId: z.uuid() });

export const OrderDraft = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  // "working" while the description is being read, then "ready", "failed" or "used" once an order was created from it.
  status: z.string(),
  title: z.string(),
  lines: z.array(z.object({ index: z.number(), title: z.string(), details: z.string(), location: z.string().nullable(), amount: z.string().nullable() })),
  orderId: z.uuid().nullable(),
});

export const DescribedOrderInput = z.object({
  id: z.string(),
  title: z.string().max(100),
  document: z.enum(["CO", "WO"]),
  pricing: Pricing,
  recipientId: z.uuid(),
  materialsBy: Provider.optional(),
  equipmentBy: Provider.optional(),
  // The lines the person kept, by their place in the draft, with their edits.
  lines: z.array(z.object({ index: z.number().int().min(0).max(40), title: z.string().trim().min(1).max(200), details: z.string().max(2000) })).min(1).max(12),
});

// ─── Rules ───────────────────────────────────────────────────────────────────────────────────────────────────────

export type CreatorRole = "GC" | "TC" | "FC";
export const CREATOR_ROLE: Record<CreatorRole, z.infer<typeof OrderBuilder>["role"]> = { GC: "general_contractor", TC: "subcontractor", FC: "crew" };
export const providerCode = (value: z.infer<typeof Provider> | undefined): "GC" | "TC" | null =>
  value === "general_contractor" ? "GC" : value === "subcontractor" ? "TC" : null;
export const providerValue = (code: string | null | undefined) => (code === "GC" ? "general_contractor" : "subcontractor");

/**
 * Why this person can't start an order here, or null when they can: the website offers New Change Order only to a
 * General Contractor, Subcontractor or Crew company on the project whose account has the create-orders permission.
 */
export function createBlocker(actorType: string | null, role: AppRole | null, isAdmin: boolean, memberPerms: MemberPermissions | null): string | null {
  if (!actorType || !["GC", "TC", "FC"].includes(actorType)) return "Your company does not have access to create work on this project.";
  if (!getEffectivePermissions(role, memberPerms, isAdmin).canCreateChangeOrders) {
    return "Your account doesn't have permission to create orders. Ask your company admin to turn it on.";
  }
  return null;
}

export interface BuilderLibrary {
  /** The project's building facts (scope record or setup answers), or null. */
  scope: unknown;
  projectType: string | null;
  scenarios: ScenarioSummary[];
  lines: { id: string; scenario_id: string; description: string }[];
}

/** The builder's places, building parts, single items and situations for one project, as the website's steps offer them. */
export function builderCatalog(lib: BuilderLibrary): Pick<z.input<typeof OrderBuilder>, "locations" | "groups"> {
  const locations = buildLocations(lib.scope).map((loc) => ({
    id: loc.id,
    label: loc.label,
    detail: loc.sub,
    systems: [...allowedSystemIdsForItem({ ...blankItem(), locationTypes: [loc.type] })].filter((id) => !!SYSTEMS[id]),
  }));
  const offered = new Set(locations.flatMap((loc) => loc.systems));
  const groups = SYSTEM_GROUPS.map((group) => ({
    label: group.label,
    systems: group.ids
      .filter((id) => offered.has(id) && !!SYSTEMS[id])
      .map((id) => {
        const system = SYSTEMS[id]!;
        return {
          id,
          label: system.label,
          trade: system.defaultTrade,
          scopes: system.scopes.flatMap((scopeId) => {
            const scope = SCOPES[scopeId];
            return scope ? [{ id: scope.id, label: scope.label, detail: scope.verbs.join(" · ") }] : [];
          }),
          situations: scenariosForSystem(lib.scenarios, id, lib.projectType).map((scenario) => ({
            id: scenario.id,
            name: scenario.name,
            fixes: lib.lines.filter((line) => line.scenario_id === scenario.id).map((line) => ({ id: line.id, text: line.description })),
          })),
        };
      }),
  })).filter((group) => group.systems.length > 0);
  return { locations, groups };
}

export function builderCauses(): z.input<typeof OrderBuilder>["causeGroups"] {
  return CAUSES.map((group) => ({
    label: group.groupLabel,
    note: group.groupMeta.replace(/^→\s*/, ""),
    causes: group.items.map((cause) => ({
      id: cause.id,
      label: cause.label,
      detail: cause.sub,
      common: cause.suggested === true,
      document: cause.docType === "CO" ? "Change Order (CO)" : "Work Order (WO)",
      billable: cause.billable === "yes" ? "Yes" : cause.billable === "maybe" ? "Maybe" : "No",
    })),
  }));
}

export const builderPricing = (): z.input<typeof OrderBuilder>["pricing"] =>
  BUILDER_PRICING_OPTIONS.map((option) => ({ type: option.type, tag: option.tag, name: option.name, detail: option.desc }));

type Choices = Omit<z.infer<typeof BuiltOrderInput>, "id" | "recipientId" | "crewId" | "rfiId">;

/**
 * The phone's choices as the website builder's own item, with every name taken from the catalog rather than from
 * the phone, so the saved order reads exactly as one built on the website. Returns why a choice can't be used.
 */
export function pickerItemFromChoices(choices: Choices, lib: BuilderLibrary): { item: PickerItem } | { error: string } {
  const places = buildLocations(lib.scope);
  const item = blankItem();
  for (const id of [...new Set(choices.locationIds)]) {
    const place = places.find((loc) => loc.id === id);
    if (!place) return { error: "That location isn't on this project. Go back and choose where the work is." };
    item.locations.push(place.label);
    item.locationTypes.push(place.type);
  }
  item.multiLocation = item.locations.length > 1;

  const system = SYSTEMS[choices.systemId];
  if (!system || !allowedSystemIdsForItem(item).has(choices.systemId)) {
    return { error: "That part of the building isn't offered at the location you chose. Go back and choose again." };
  }
  item.system = system.id;
  item.systemName = system.label;

  const situations = scenariosForSystem(lib.scenarios, system.id, lib.projectType);
  let custom = 0;
  for (const entry of choices.work) {
    const given = [entry.scopeId, entry.fixId, entry.text].filter((value) => value !== undefined).length;
    if (given !== 1) return { error: "Choose at least one scope item." };
    if (entry.scopeId !== undefined) {
      const scope = system.scopes.includes(entry.scopeId) ? SCOPES[entry.scopeId] : undefined;
      if (!scope) return { error: "One of the items isn't offered for that part of the building. Go back and choose again." };
      item.workTypes.add(scope.id);
      item.workNames[scope.id] = scope.label;
    } else if (entry.fixId !== undefined) {
      const line = lib.lines.find((row) => row.id === entry.fixId);
      const situation = line ? situations.find((row) => row.id === line.scenario_id) : undefined;
      if (!line || !situation) return { error: "One of the suggested fixes isn't offered for that part of the building. Go back and choose again." };
      const key = scenarioLineKey(line.id);
      item.workTypes.add(key);
      item.workNames[key] = line.description;
      item.workScenario = { ...item.workScenario, [key]: situation.name };
    } else if (entry.text !== undefined) {
      const key = `custom:${custom++}`;
      item.workTypes.add(key);
      item.workNames[key] = entry.text;
    }
  }

  const cause = CAUSES.flatMap((group) => group.items).find((entry) => entry.id === choices.causeId);
  if (!cause) return { error: "Choose what caused the change." };
  item.causeId = cause.id;
  item.causeName = cause.label;
  item.docType = cause.docType;
  item.billable = cause.billable;
  item.reason = cause.reason;

  const pricing = BUILDER_PRICING_OPTIONS.find((option) => option.type === choices.pricing);
  if (!pricing) return { error: "Choose a pricing model for every item, even when keeping Fixed Price." };
  item.pricingType = pricing.type;
  item.pricingName = pricing.name;
  item.pricingConfirmed = true;

  item.narrative = choices.notes?.trim() ?? "";
  item.materialsNeeded = choices.materialsNeeded;
  item.equipmentNeeded = choices.equipmentNeeded;
  item.materialResponsible = providerCode(choices.materialsBy) ?? "TC";
  item.equipmentResponsible = providerCode(choices.equipmentBy) ?? "TC";
  return { item };
}

/** An AI draft as the phone shows it: still being read, ready with its lines, failed, or already used for an order. */
export function draftView(row: { id: string; project_id: string; status: string | null; output_json?: unknown; finalized_co_id?: string | null }): z.input<typeof OrderDraft> {
  const used = !!row.finalized_co_id || row.status === "finalized";
  const status = used ? "used" : row.status === "succeeded" ? "ready" : row.status === "failed" ? "failed" : "working";
  const lines = status === "ready" ? linesFromIntake(row as { output_json?: any }) : [];
  const title = (row.output_json as { package_title?: unknown } | null)?.package_title;
  return {
    id: row.id,
    projectId: row.project_id,
    status,
    title: typeof title === "string" ? title : "",
    lines: lines.map((line, index) => ({
      index,
      title: line.title,
      details: line.problem,
      location: line.location_hint?.trim() || null,
      amount: line.qty == null ? null : `${line.qty}${line.unit ? ` ${line.unit}` : ""}`,
    })),
    orderId: row.finalized_co_id ?? null,
  };
}

/**
 * The kept lines of a draft with the person's edits. Everything else on a line (quantity, unit, place, grouping)
 * stays as the draft recorded it. Returns why the lines can't be used.
 */
export function describedLines(row: { output_json?: unknown }, kept: z.infer<typeof DescribedOrderInput>["lines"]) {
  const stored = linesFromIntake(row as { output_json?: any });
  const seen = new Set<number>();
  const lines = [];
  for (const entry of kept) {
    const base = stored[entry.index];
    if (!base || seen.has(entry.index)) return { error: "The scope items changed. Describe the work again." } as const;
    seen.add(entry.index);
    lines.push({ ...base, title: entry.title, problem: entry.details });
  }
  return { lines } as const;
}
