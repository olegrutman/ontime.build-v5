import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import {
  type AddEquipmentCostInput,
  type AddOwnerBillingInput,
  type ProjectEquipment,
  type ProjectOwnerMoney,
  projectEquipment,
  projectOwnerMoney,
  type UpdateOwnerBillingInput,
} from "./api-schemas/project-money";
import { equipmentFormError } from "./equipmentCost";
import { deleteEquipmentCost, EQUIPMENT_BUCKET, equipmentCompanyOn, equipmentDocument, insertEquipmentCost, loadEquipmentCosts } from "./equipmentCostData";
import {
  addOwnerBilling,
  deleteOwnerBilling,
  loadOwnerBillings,
  markOwnerBillingCollected,
  newOwnerBillingProblem,
  ownerCollectedProblem,
  setOwnerBillingCollected,
} from "./ownerBillings";
import { OWNER_PRICE_INVALID, saveOwnerPriceWith } from "./ownerPriceData";
import { refusal } from "./phone-orders.server";
import { myCompanies } from "./phone-project.server";
import { emptyProjectFinancialsState, loadProjectFinancials, stateSink } from "./projectFinancialsData";

type Db = SupabaseClient<Database>;

async function projectFacts(db: Db, projectId: string) {
  const project = await db.from("projects").select("id, name").eq("id", projectId).maybeSingle();
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  return project.data;
}

/** The person's company that has joined the project; equipment costs belong to it alone. */
async function equipmentSide(db: Db, userId: string, projectId: string) {
  const [project, { orgs, orgIds }] = await Promise.all([projectFacts(db, projectId), myCompanies(db, userId)]);
  const orgId = await equipmentCompanyOn(db, projectId, orgIds);
  const company = orgs.find((org) => org.id === orgId) ?? null;
  // A Supplier has no equipment ledger on the website.
  const usable = company && company.type !== "SUPPLIER" ? company : null;
  return { project, orgId: usable?.id ?? null, isCrew: usable?.type === "FC" };
}

export async function loadProjectEquipment(db: Db, userId: string, projectId: string, today: string, site: string): Promise<z.input<typeof ProjectEquipment>> {
  const side = await equipmentSide(db, userId, projectId);
  const entries = side.orgId ? await loadEquipmentCosts(db, side.orgId, projectId) : [];
  return projectEquipment(side.project, entries, { canAdd: !!side.orgId, isCrew: side.isCrew, today, url: `${site}/project/${projectId}/overview` });
}

function photoBytes(data: string): Uint8Array | null {
  try {
    const raw = atob(data.replace(/^data:[^,]*,/, ""));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    // A JPEG starts with FF D8.
    return bytes[0] === 0xff && bytes[1] === 0xd8 ? bytes : null;
  } catch {
    return null;
  }
}

/** Logs one equipment cost for the person's company, with an optional photo of the invoice stored where the website stores them. */
export async function addEquipmentCost(db: Db, userId: string, input: z.infer<typeof AddEquipmentCostInput>, today: string, site: string) {
  const side = await equipmentSide(db, userId, input.id);
  if (!side.orgId) throw apiError(403, "Your company hasn't joined this project, so it can't log equipment costs here.");
  const form = {
    vendor: input.vendor,
    description: input.description,
    invoiceNumber: input.invoiceNumber ?? "",
    entryDate: input.entryDate,
    rentalStart: input.rentalStart ?? "",
    rentalEnd: input.rentalEnd ?? "",
    amount: input.amount,
  };
  const problem = equipmentFormError(form);
  if (problem) throw apiError(400, problem);
  if ([form.entryDate, form.rentalStart, form.rentalEnd].some((day) => day && !/^\d{4}-\d{2}-\d{2}$/.test(day))) throw apiError(400, "Enter the dates as days.");

  let path: string | null = null;
  if (input.photo) {
    const bytes = photoBytes(input.photo);
    if (!bytes) throw apiError(400, "This photo couldn't be read. Try another one.");
    path = `${side.orgId}/${input.id}/${crypto.randomUUID()}.jpg`;
    const stored = await db.storage.from(EQUIPMENT_BUCKET).upload(path, bytes, { contentType: "image/jpeg", upsert: false });
    if (stored.error) {
      console.error("Equipment invoice photo was not stored:", stored.error.message);
      throw apiError(409, "The photo of the invoice couldn't be saved.");
    }
  }
  try {
    await insertEquipmentCost(db, {
      orgId: side.orgId, projectId: input.id, userId, isCrew: side.isCrew, vendor: form.vendor, description: form.description, invoiceNumber: form.invoiceNumber,
      entryDate: form.entryDate, rentalStart: form.rentalStart, rentalEnd: form.rentalEnd, amount: input.amount, documentPath: path, documentName: path ? "invoice-photo.jpg" : null,
    });
  } catch (error) {
    if (path) await db.storage.from(EQUIPMENT_BUCKET).remove([path]);
    throw refusal(error as { code?: string; message?: string });
  }
  return loadProjectEquipment(db, userId, input.id, today, site);
}

/** One of the company's own equipment costs; row policies hide everyone else's. */
async function ownEquipmentCost(db: Db, userId: string, id: string) {
  const entry = await db.from("actual_cost_entries").select("id, project_id, organization_id, cost_category, tracker_category, equipment_document_path, tracker_receipt_path").eq("id", id).maybeSingle();
  if (entry.error) throw entry.error;
  const { orgIds } = await myCompanies(db, userId);
  if (!entry.data || !entry.data.project_id || !orgIds.includes(entry.data.organization_id)) throw apiError(404, "Equipment cost not found");
  return { ...entry.data, project_id: entry.data.project_id };
}

export async function removeEquipmentCost(db: Db, userId: string, id: string, today: string, site: string) {
  const entry = await ownEquipmentCost(db, userId, id);
  try {
    await deleteEquipmentCost(db, entry, entry.organization_id);
  } catch (error) {
    const known = error as { code?: string; message?: string };
    throw known.code ? refusal(known) : apiError(409, "This cost could not be removed.");
  }
  return loadProjectEquipment(db, userId, entry.project_id, today, site);
}

export async function equipmentDocumentLink(db: Db, userId: string, id: string): Promise<{ url: string }> {
  const entry = await ownEquipmentCost(db, userId, id);
  const doc = equipmentDocument(entry);
  if (!doc) throw apiError(404, "No invoice is attached to this cost.");
  const signed = await db.storage.from(doc.bucket).createSignedUrl(doc.path, 60);
  if (signed.error || !signed.data?.signedUrl) throw apiError(409, "The attached invoice couldn't be opened.");
  return { url: signed.data.signedUrl };
}

/** The owner side of a project, for the General Contractor company the person belongs to; nobody else has one. */
async function ownerSide(db: Db, userId: string, projectId: string) {
  const [project, { orgs, orgIds }] = await Promise.all([projectFacts(db, projectId), myCompanies(db, userId)]);
  const state = emptyProjectFinancialsState(false);
  await loadProjectFinancials(db, { projectId, userId, orgIds }, stateSink(state));
  const gc = orgs.find((org) => org.id === state.gcOrgId && org.type === "GC");
  if (!gc) throw apiError(403, "Only the General Contractor on this project keeps an owner price and owner billings.");
  return { project, gcOrgId: gc.id, state };
}

async function ownerMoney(db: Db, side: Awaited<ReturnType<typeof ownerSide>>, price: number | null, site: string): Promise<z.input<typeof ProjectOwnerMoney>> {
  const { rows, error } = await loadOwnerBillings(db, side.project.id, side.gcOrgId);
  if (error) throw refusal(error);
  return projectOwnerMoney(side.project, price, rows, `${site}/project/${side.project.id}/overview`);
}

export async function loadProjectOwnerMoney(db: Db, userId: string, projectId: string, site: string) {
  const side = await ownerSide(db, userId, projectId);
  return ownerMoney(db, side, side.state.ownerContractValue, site);
}

export async function setProjectOwnerPrice(db: Db, userId: string, projectId: string, amount: number, site: string) {
  const side = await ownerSide(db, userId, projectId);
  if (!(amount > 0)) throw apiError(400, OWNER_PRICE_INVALID);
  const saved = await saveOwnerPriceWith(db, { projectId, gcOrgId: side.gcOrgId, userId, contracts: side.state.contracts, amount });
  if (!saved) throw apiError(409, "Could not save the owner price");
  return ownerMoney(db, side, amount, site);
}

export async function addProjectOwnerBilling(db: Db, userId: string, input: z.infer<typeof AddOwnerBillingInput>, site: string) {
  const side = await ownerSide(db, userId, input.id);
  const existing = await loadOwnerBillings(db, input.id, side.gcOrgId);
  if (existing.error) throw refusal(existing.error);
  const draft = { billingNumber: input.number ?? "", billed: input.billed, collected: input.collected ?? 0 };
  const problem = newOwnerBillingProblem(draft, existing.rows);
  if (problem) throw apiError(400, problem);
  const { error } = await addOwnerBilling(db, {
    projectId: input.id, gcOrgId: side.gcOrgId, userId, ...draft, billedAt: input.billedAt, collectedAt: input.collectedAt ?? "", notes: input.notes ?? "",
  });
  if (error) throw refusal(error);
  return ownerMoney(db, side, side.state.ownerContractValue, site);
}

async function ownerBilling(db: Db, userId: string, id: string) {
  const row = await db.from("gc_owner_billings").select("id, project_id, billed_amount, collected_amount, collected_at").eq("id", id).maybeSingle();
  if (row.error) throw row.error;
  if (!row.data) throw apiError(404, "Owner billing not found");
  return { row: row.data, side: await ownerSide(db, userId, row.data.project_id) };
}

export async function updateProjectOwnerBilling(db: Db, userId: string, input: z.infer<typeof UpdateOwnerBillingInput>, today: string, site: string) {
  const { row, side } = await ownerBilling(db, userId, input.id);
  if (input.collected === undefined) {
    const { error } = await markOwnerBillingCollected(db, row, today);
    if (error) throw refusal(error);
  } else {
    const problem = ownerCollectedProblem(input.collected, Number(row.billed_amount));
    if (problem) throw apiError(400, problem);
    const { error } = await setOwnerBillingCollected(db, row, input.collected, today);
    if (error) throw refusal(error);
  }
  return ownerMoney(db, side, side.state.ownerContractValue, site);
}

export async function removeProjectOwnerBilling(db: Db, userId: string, id: string, site: string) {
  const { row, side } = await ownerBilling(db, userId, id);
  const { error } = await deleteOwnerBilling(db, row.id);
  if (error) throw refusal(error);
  return ownerMoney(db, side, side.state.ownerContractValue, site);
}
