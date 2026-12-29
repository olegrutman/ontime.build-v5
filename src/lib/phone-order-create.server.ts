import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import { pickerStepError } from "@/components/change-orders/picker-v3/pickerFlow";
import { REVIEW_STEP, type PickerState } from "@/components/change-orders/picker-v3/types";
import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import {
  CREATOR_ROLE,
  type AddOrderItemsInput,
  type BuilderLibrary,
  type BuiltOrderInput,
  type CreatedOrder,
  type CreatorRole,
  type DescribedOrderInput,
  type OrderBuilder,
  type OrderDraft,
  builderCatalog,
  builderCauses,
  builderPricing,
  createBlocker,
  describedLines,
  draftView,
  pickerItemFromChoices,
  providerCode,
  providerValue,
} from "@/lib/api-schemas/order-create";
import { loadBuilderScope } from "@/lib/coBuilderCatalog";
import { saveIntakeOrder } from "@/lib/coIntake";
import { coAbbrev, coLabel } from "@/lib/coLabel";
import { generateCONumberWith } from "@/lib/coNumber";
import { savePickerOrderWith } from "@/lib/coPickerSave";
import { loadCORoutingTargets, type CORouting } from "@/lib/coRouting";
import { roleNames } from "@/lib/phone-order-list.server";
import { refusal } from "@/lib/phone-orders.server";
import { SCENARIO_TAG_SYSTEMS, type ScenarioSummary } from "@/lib/scenarioSystems";
import type { AppRole, MemberPermissions } from "@/types/organization";

type Db = SupabaseClient<Database>;

interface Creator {
  project: { id: string; name: string; isTM: boolean; projectType: string | null };
  /** The company the order is created as: the one the save step itself picks. */
  orgId: string | null;
  orgName: string;
  role: CreatorRole;
  blocked: string | null;
}

/**
 * Who is creating: the person's company on the project (the earliest-founded one that has joined, as the save step
 * picks it) and whether their account may create orders (the website's New Change Order permission).
 */
async function creator(db: Db, userId: string, projectId: string): Promise<Creator> {
  const [project, roles] = await Promise.all([
    db.from("projects").select("id, name, contract_mode, project_type").eq("id", projectId).maybeSingle(),
    db
      .from("user_org_roles")
      .select("id, organization_id, role, is_admin, created_at, organization:organizations(id, name, type, created_at)")
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
  ]);
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  if (roles.error) throw roles.error;

  const orgIds = roles.data.map((row) => row.organization_id);
  const joined = orgIds.length
    ? await db.from("project_participants").select("organization_id").eq("project_id", projectId).eq("invite_status", "ACCEPTED").in("organization_id", orgIds)
    : { data: [], error: null };
  if (joined.error) throw joined.error;
  const joinedIds = new Set(joined.data.map((row) => row.organization_id));
  const actor = roles.data
    .flatMap((row) => (row.organization && joinedIds.has(row.organization_id) ? [row.organization] : []))
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())[0];

  const first = roles.data[0];
  const perms = first ? await db.from("member_permissions").select("*").eq("user_org_role_id", first.id).maybeSingle() : { data: null };
  const actorType = actor ? String(actor.type).toUpperCase() : null;
  const blocked = createBlocker(actorType, (first?.role ?? null) as AppRole | null, first?.is_admin === true, (perms.data ?? null) as MemberPermissions | null);

  return {
    project: { id: project.data.id, name: project.data.name, isTM: project.data.contract_mode === "tm", projectType: project.data.project_type ?? null },
    orgId: actor?.id ?? null,
    orgName: actor?.name ?? "",
    role: actorType === "GC" || actorType === "FC" ? actorType : "TC",
    blocked,
  };
}

/** The building facts and the situation library the builder's steps are drawn from. */
async function library(db: Db, creatorInfo: Creator): Promise<BuilderLibrary> {
  const [scope, scenarios] = await Promise.all([
    loadBuilderScope(db, creatorInfo.project.id),
    db.from("co_scenarios").select("id, name, system_tag, project_types, problem_tags").in("system_tag", Object.keys(SCENARIO_TAG_SYSTEMS)).order("name", { ascending: true }),
  ]);
  if (scenarios.error) throw scenarios.error;
  const ids = scenarios.data.map((row) => row.id);
  const lines = ids.length
    ? await db.from("co_scenario_lines").select("id, scenario_id, description").in("scenario_id", ids).order("line_no", { ascending: true })
    : { data: [], error: null };
  if (lines.error) throw lines.error;
  return { scope, projectType: creatorInfo.project.projectType, scenarios: scenarios.data as ScenarioSummary[], lines: lines.data };
}

async function routing(db: Db, creatorInfo: Creator): Promise<CORouting> {
  if (!creatorInfo.orgId) return { targets: [], defaultId: null, myRole: null };
  return loadCORoutingTargets(db, creatorInfo.project.id, creatorInfo.orgId);
}

/** Crew companies on the project's team, as the builder's "Request Crew hours" lists them. */
async function crewCompanies(db: Db, projectId: string): Promise<{ id: string; name: string }[]> {
  const team = await db
    .from("project_team")
    .select("org_id, organization:organizations!project_team_org_id_fkey(id, name, type)")
    .eq("project_id", projectId)
    .eq("organization.type", "FC");
  if (team.error) throw team.error;
  const unique = new Map<string, { id: string; name: string }>();
  for (const row of team.data) {
    const organization = row.organization as { id: string; name: string; type: string } | null;
    if (!organization || organization.type !== "FC" || !row.org_id) continue;
    unique.set(row.org_id, { id: row.org_id, name: organization.name });
  }
  return [...unique.values()];
}

async function openRfis(db: Db, projectId: string): Promise<{ id: string; label: string }[]> {
  const rfis = await db.from("rfis").select("id, rfi_number, title").eq("project_id", projectId).eq("status", "open").order("rfi_number");
  if (rfis.error) return [];
  return rfis.data.map((row) => ({ id: row.id, label: [row.rfi_number, row.title].filter(Boolean).join(" — ") }));
}

/** The project contract's answer to who provides materials, as the website's Describe screen pre-fills it. */
async function contractProvider(db: Db, projectId: string): Promise<"GC" | "TC"> {
  const contract = await db.from("project_contracts").select("material_responsibility").eq("project_id", projectId).not("material_responsibility", "is", null).limit(1).maybeSingle();
  return contract.data?.material_responsibility === "GC" ? "GC" : "TC";
}

/** "New Change Order" when this person may start an order on the project in the app, else nothing. */
export async function orderCreateLabel(db: Db, userId: string, projectId: string): Promise<string | undefined> {
  const who = await creator(db, userId, projectId);
  return who.blocked ? undefined : `New ${coLabel(who.project.isTM ? "WO" : "CO", false)}`;
}

export async function loadOrderBuilder(db: Db, userId: string, projectId: string, site: string): Promise<z.input<typeof OrderBuilder>> {
  const who = await creator(db, userId, projectId);
  const [lib, route, names, crews, rfis, provider] = await Promise.all([
    library(db, who),
    routing(db, who),
    roleNames(db, projectId),
    crewCompanies(db, projectId),
    openRfis(db, projectId),
    contractProvider(db, projectId),
  ]);
  const docType = who.project.isTM ? ("WO" as const) : ("CO" as const);
  const documents = [
    { value: "CO", name: "Change Order", detail: "Fixed-price change to the contract sum.", suggested: !who.project.isTM },
    { value: "WO", name: "Work Order", detail: "T&M work, tracked by hours and materials.", suggested: who.project.isTM },
  ];
  return {
    project: { id: who.project.id, name: who.project.name },
    document: coLabel(docType, false),
    abbrev: coAbbrev(docType),
    canCreate: !who.blocked,
    blocked: who.blocked,
    company: who.orgName,
    role: CREATOR_ROLE[who.role],
    names: { generalContractor: names.GC, subcontractor: names.TC, crew: names.FC },
    ...builderCatalog(lib),
    causeGroups: builderCauses(),
    pricing: builderPricing(),
    fixedNote: {
      title: "Work already completed?",
      detail: "Create the draft and add a price to every item first. Then mark the entire order completed; all unfinished items will be completed with it.",
    },
    recipients: route.targets.map((target) => ({ id: target.id, name: target.name })),
    chooseRecipient: who.role === "GC",
    recipientId: route.defaultId,
    canRequestCrew: who.role !== "FC",
    crews: who.role === "FC" ? [] : crews,
    rfis,
    describe: {
      // Remodel / T&M projects only use Work Orders.
      documents: who.project.isTM ? documents.filter((doc) => doc.value === "WO") : documents,
      askProviders: who.role !== "FC",
      providedBy: providerValue(provider),
      examples: [
        "Owner wants to move the kitchen wall 2ft east, main floor.",
        "Add 3 recessed lights in the primary bedroom ceiling.",
        "Re-frame the basement stair landing per RFI #14.",
      ],
    },
    url: `${site}/project/${projectId}/change-orders/start`,
  };
}

async function created(db: Db, orderId: string): Promise<z.input<typeof CreatedOrder>> {
  const order = await db.from("change_orders").select("id, co_number, document_type").eq("id", orderId).maybeSingle();
  if (order.error) throw order.error;
  return {
    id: orderId,
    number: order.data?.co_number?.trim() || null,
    document: coLabel(order.data?.document_type === "WO" ? "WO" : "CO", false),
  };
}

/** Creates a draft order from the builder's choices through the website's own checks and save step. */
export async function createBuiltOrder(db: Db, userId: string, projectId: string, input: z.infer<typeof BuiltOrderInput>): Promise<z.input<typeof CreatedOrder>> {
  const who = await creator(db, userId, projectId);
  if (who.blocked || !who.orgId) throw apiError(403, who.blocked ?? "Your company does not have access to create work on this project.");
  const [lib, route] = await Promise.all([library(db, who), routing(db, who)]);

  const built = pickerItemFromChoices(input, lib);
  if ("error" in built) throw apiError(400, built.error);

  const targetIds = new Set(route.targets.map((target) => target.id));
  const chosen = who.role === "GC" ? (input.recipientId && targetIds.has(input.recipientId) ? input.recipientId : null) : null;
  const assignedToOrgId = who.role === "GC" ? chosen : route.defaultId;

  let crewId: string | null = null;
  if (input.crewId) {
    const crews = who.role === "FC" ? [] : await crewCompanies(db, projectId);
    if (!crews.some((crew) => crew.id === input.crewId)) throw apiError(400, "Choose the Crew company that will provide input.");
    crewId = input.crewId;
  }
  let rfiId: string | null = null;
  if (input.rfiId) {
    const rfis = await openRfis(db, projectId);
    if (!rfis.some((rfi) => rfi.id === input.rfiId)) throw apiError(400, "That RFI isn't open on this project any more. Remove the link and try again.");
    rfiId = input.rfiId;
  }

  const state: PickerState = {
    step: REVIEW_STEP,
    currentItemIndex: 0,
    items: [built.item],
    collaboration: { assignedTcOrgId: chosen, requestFcInput: !!crewId, assignedFcOrgId: crewId },
    role: who.role,
    submitted: false,
    linkedRfiId: rfiId,
  };
  const problem = pickerStepError(state, REVIEW_STEP, !!assignedToOrgId);
  if (problem) throw apiError(400, problem);

  try {
    const ids = await savePickerOrderWith(db, { projectId, state, detectedRole: who.role, orgId: who.orgId, assignedToOrgId, isTM: who.project.isTM });
    return await created(db, ids[0]!);
  } catch (error) {
    throw refusal(error as { code?: string; message?: string });
  }
}

/** Hands the description to the same AI scope reader the website uses and returns the draft to watch. */
export async function startOrderDraft(db: Db, userId: string, projectId: string, text: string): Promise<{ draftId: string }> {
  const who = await creator(db, userId, projectId);
  if (who.blocked) throw apiError(403, who.blocked);
  const started = await db.functions.invoke("co-ai-intake", { body: { project_id: projectId, source_kind: "paste", raw_text: text } });
  const draftId = (started.data as { intake_id?: unknown } | null)?.intake_id;
  if (started.error || typeof draftId !== "string") {
    console.error("Order description was not started:", started.error?.message ?? started.data);
    throw apiError(502, "The description couldn't be read right now. Try again in a moment.");
  }
  return { draftId };
}

async function draftRow(db: Db, userId: string, draftId: string) {
  const row = await db.from("co_ai_intakes").select("id, project_id, status, output_json, raw_text, finalized_co_id, created_by").eq("id", draftId).maybeSingle();
  if (row.error) throw row.error;
  if (!row.data || row.data.created_by !== userId) throw apiError(404, "Draft not found");
  return row.data;
}

export async function loadOrderDraft(db: Db, userId: string, draftId: string): Promise<z.input<typeof OrderDraft>> {
  return draftView(await draftRow(db, userId, draftId));
}

/** Creates a draft order from a described change, with the person's edits, through the website's own save step. */
export async function createDescribedOrder(db: Db, userId: string, draftId: string, input: z.infer<typeof DescribedOrderInput>): Promise<z.input<typeof CreatedOrder>> {
  const draft = await draftRow(db, userId, draftId);
  const view = draftView(draft);
  if (view.status === "used") throw apiError(409, "An order was already created from this description.");
  if (view.status !== "ready") throw apiError(409, "The scope items aren't ready yet.");

  const who = await creator(db, userId, draft.project_id);
  if (who.blocked || !who.orgId) throw apiError(403, who.blocked ?? "Your company does not have access to create work on this project.");

  const kept = describedLines(draft, input.lines);
  if ("error" in kept) throw apiError(400, kept.error);

  const route = await routing(db, who);
  if (!route.targets.some((target) => target.id === input.recipientId)) {
    throw apiError(
      400,
      route.targets.length === 0
        ? "Choose the company this goes to. If the list is empty, ask your project admin to confirm who hired you on this project."
        : "That company cannot receive this item. Send it to the company directly above you.",
    );
  }

  // Remodel / T&M projects only use Work Orders, whatever was sent.
  const isWO = who.project.isTM || input.document === "WO";
  const provider = who.role === "FC" ? null : await contractProvider(db, draft.project_id);
  const override = (value: "GC" | "TC" | null) => (provider && value && value !== provider ? value : null);

  try {
    const coNumber = await generateCONumberWith(db, { projectId: draft.project_id, creatorOrgId: who.orgId, assignedToOrgId: input.recipientId, isTM: isWO });
    const orderId = await saveIntakeOrder(db, {
      projectId: draft.project_id,
      orgId: who.orgId,
      userId,
      role: who.role,
      coNumber,
      orderTitle: input.title,
      isWO,
      pricingType: input.pricing,
      assignedOrgId: input.recipientId,
      intakeId: draft.id,
      text: draft.raw_text ?? "",
      materialOverride: override(providerCode(input.materialsBy)),
      equipmentOverride: override(providerCode(input.equipmentBy)),
      lines: kept.lines,
    });
    return await created(db, orderId);
  } catch (error) {
    throw refusal(error as { code?: string; message?: string });
  }
}

/**
 * Adds scope items to an existing order from the builder's choices, through the website's own add-items save
 * (one transaction with its history line). The order keeps its pricing model, recipient and number.
 */
export async function addBuiltItems(
  db: Db,
  userId: string,
  order: { id: string; projectId: string; pricingType: string | null },
  input: z.infer<typeof AddOrderItemsInput>,
): Promise<void> {
  const who = await creator(db, userId, order.projectId);
  if (!who.orgId) throw apiError(403, "Your company does not have access to this project's orders.");
  const lib = await library(db, who);
  const pricing = order.pricingType === "tm" || order.pricingType === "nte" ? order.pricingType : "fixed";
  const built = pickerItemFromChoices({ ...input, pricing }, lib);
  if ("error" in built) throw apiError(400, built.error);

  const state: PickerState = {
    step: REVIEW_STEP,
    currentItemIndex: 0,
    items: [built.item],
    collaboration: { assignedTcOrgId: null, requestFcInput: false, assignedFcOrgId: null },
    role: who.role,
    submitted: false,
    linkedRfiId: null,
  };
  // The order already has its recipient, so only the item's own steps are checked.
  for (const step of [1, 2, 3, 4]) {
    const problem = pickerStepError(state, step, true);
    if (problem) throw apiError(400, problem);
  }

  try {
    await savePickerOrderWith(db, { projectId: order.projectId, addToCoId: order.id, state, detectedRole: who.role, orgId: who.orgId, assignedToOrgId: null, isTM: who.project.isTM });
  } catch (error) {
    throw refusal(error as { code?: string; message?: string });
  }
}
