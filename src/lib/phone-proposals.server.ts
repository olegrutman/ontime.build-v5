import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import {
  type ProjectProposals,
  type ProposalForm,
  type ProposalPdf,
  type ProposalRow,
  type ProposalValues,
  proposalInput,
  proposalRow,
  savedProposalValues,
  startingProposalValues,
} from "@/lib/api-schemas/proposals";
import { loadChangeOrderList } from "@/lib/changeOrdersData";
import { coAmountOf } from "@/lib/coListView";
import {
  type ProposalParties,
  type ProposalStatus,
  type ProposalWithDetails,
  DEFAULT_PROPOSAL_TERMS,
  PROPOSAL_SCOPE_OPTIONS,
  createProposalWith,
  deleteProposalWith,
  formatProposalAddress,
  loadProposal,
  loadProposalParties,
  loadProposals,
  proposalSaveProblem,
  setProposalStatusWith,
  updateProposalWith,
} from "@/lib/coProposals";
import { orderViewer, type OrderViewer } from "@/lib/phone-order-list.server";

type Db = SupabaseClient<Database>;
type Values = z.infer<typeof ProposalValues>;

const NO_PAYER = "A project contract must identify the company that pays for this work.";

async function projectOf(db: Db, projectId: string) {
  const project = await db.from("projects").select("id, name, contract_mode").eq("id", projectId).maybeSingle();
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  return project.data;
}

/** The project's parties for a quote, or why none can be written here. */
async function partiesOf(db: Db, projectId: string, viewer: OrderViewer): Promise<{ parties: ProposalParties | null; blocked: string | null }> {
  if (!["GC", "TC", "FC"].includes(viewer.orgType)) return { parties: null, blocked: "Quotes are written by the companies doing or managing the work." };
  try {
    const parties = await loadProposalParties(db, projectId, viewer.orgId);
    if (!parties?.issuer) return { parties: null, blocked: NO_PAYER };
    return { parties, blocked: parties.issuer.type !== "GC" && !parties.recipients.length ? NO_PAYER : null };
  } catch (error) {
    console.warn("Proposal parties were not loaded:", error instanceof Error ? error.message : error);
    return { parties: null, blocked: "Could not load the proposal parties. Try again in a moment." };
  }
}

/** The company's saved quotes on a project, as the website's "Quotes / proposals" card lists them. */
export async function loadProjectProposals(db: Db, userId: string, projectId: string): Promise<z.input<typeof ProjectProposals>> {
  const project = await projectOf(db, projectId);
  const viewer = await orderViewer(db, userId, projectId);
  const [proposals, who] = await Promise.all([loadProposals(db, projectId, viewer.orgId), partiesOf(db, projectId, viewer)]);
  return { project: { id: project.id, name: project.name }, proposals: proposals.map(proposalRow), blocked: who.blocked };
}

async function ownProposal(db: Db, userId: string, proposalId: string): Promise<{ proposal: ProposalWithDetails; viewer: OrderViewer }> {
  const proposal = await loadProposal(db, proposalId);
  if (!proposal) throw apiError(404, "Quote not found");
  const viewer = await orderViewer(db, userId, proposal.project_id);
  // Each company works on its own quotes only.
  if (!viewer.orgIds.includes(proposal.org_id)) throw apiError(404, "Quote not found");
  return { proposal, viewer: { ...viewer, orgId: proposal.org_id } };
}

/** The work orders a quote can bundle, priced as the website's list prices them for this company. */
async function quotableOrders(db: Db, projectId: string, viewer: OrderViewer, editingId: string | null) {
  const [listed, proposals] = await Promise.all([
    loadChangeOrderList(db, { projectId, orgId: viewer.orgId, coV4: viewer.coV4 }),
    loadProposals(db, projectId, viewer.orgId),
  ]);
  const orders = listed.items.filter((co) => co.status !== "withdrawn");
  const ids = orders.map((co) => co.id);
  const [scope, materials, equipment] = ids.length
    ? await Promise.all([
        db.from("co_line_items").select("co_id, item_name").in("co_id", ids).order("sort_order"),
        db.from("co_material_items").select("co_id").in("co_id", ids),
        db.from("co_equipment_items").select("co_id").in("co_id", ids),
      ])
    : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
  if (scope.error) throw scope.error;
  const withMaterials = new Set((materials.data ?? []).map((row) => row.co_id));
  const withEquipment = new Set((equipment.data ?? []).map((row) => row.co_id));
  const inQuote = new Map<string, string>();
  for (const proposal of proposals) {
    if (proposal.status === "declined" || proposal.id === editingId) continue;
    for (const item of proposal.items ?? []) inQuote.set(item.change_order_id, proposal.proposal_number);
  }
  return { orders, scope: scope.data ?? [], withMaterials, withEquipment, inQuote };
}

/** Everything the phone's quote builder shows: parties, the orders that can go in, and the saved quote when editing. */
export async function loadProposalForm(db: Db, userId: string, projectId: string, proposalId: string | null): Promise<z.input<typeof ProposalForm>> {
  const project = await projectOf(db, projectId);
  let viewer = await orderViewer(db, userId, projectId);
  let saved: ProposalWithDetails | null = null;
  if (proposalId) {
    const own = await ownProposal(db, userId, proposalId);
    if (own.proposal.project_id !== projectId) throw apiError(404, "Quote not found");
    saved = own.proposal;
    viewer = own.viewer;
  }
  const [who, quotable] = await Promise.all([partiesOf(db, projectId, viewer), quotableOrders(db, projectId, viewer, saved?.id ?? null)]);
  const parties = who.parties;
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

  return {
    project: { id: project.id, name: project.name },
    number: saved?.proposal_number ?? null,
    issuer: { name: parties?.issuer.name ?? "", address: formatProposalAddress(parties?.issuer.address), phone: parties?.issuer.phone ?? null },
    recipients: (parties?.recipients ?? []).map((party) => ({ id: party.id, name: party.name, address: formatProposalAddress(party.address), phone: party.phone ?? null })),
    ownerNote: parties?.issuer.type === "GC" && !parties.owner ? "Owner details are not recorded. Enter the recipient's details below." : null,
    orders: quotable.orders.map((co) => ({
      id: co.id,
      number: co.co_number?.trim() || "—",
      title: co.title?.trim() || "Untitled",
      location: text(co.location_tag),
      description: text((co as { problem_summary?: unknown }).problem_summary) ?? text(co.reason_note),
      scope: quotable.scope.filter((item) => item.co_id === co.id).map((item) => item.item_name),
      amount: Number(coAmountOf(co) ?? 0),
      materials: quotable.withMaterials.has(co.id),
      equipment: quotable.withEquipment.has(co.id),
      inQuote: quotable.inQuote.get(co.id) ?? null,
    })),
    scopeOptions: PROPOSAL_SCOPE_OPTIONS.map((option) => ({ value: option.value, label: option.label })),
    standardTerms: DEFAULT_PROPOSAL_TERMS,
    values: saved ? savedProposalValues(saved) : parties ? startingProposalValues(parties) : { ...startingProposalValues({ issuer: { id: "", name: "", type: "", logo_url: null, address: null, phone: null }, recipients: [], owner: null, owner_email: null, site_address: null, project_name: project.name }) },
    blocked: who.blocked,
  };
}

/** The website builder's own checks, with every amount read here rather than taken from the phone. */
async function checked(db: Db, projectId: string, viewer: OrderViewer, values: Values, editingId: string | null) {
  const [who, listed] = await Promise.all([partiesOf(db, projectId, viewer), loadChangeOrderList(db, { projectId, orgId: viewer.orgId, coV4: viewer.coV4 })]);
  const byId = new Map(listed.items.map((co) => [co.id, co]));
  const orderIds = [...new Set(values.orderIds)];
  const orders = orderIds.map((id) => byId.get(id));
  if (orders.some((co) => !co || co.status === "withdrawn")) throw apiError(400, "One of the work orders is no longer available. Go back and choose again.");
  const problem = proposalSaveProblem({
    orderCount: orderIds.length,
    scopeType: values.scopeType,
    clientName: values.clientName,
    clientCompany: values.clientCompany,
    parties: who.parties,
    partiesFailed: !who.parties,
    recipientId: values.recipientId,
    orders: orders.flatMap((co) => (co ? [{ org_id: co.org_id, assigned_to_org_id: co.assigned_to_org_id }] : [])),
  });
  if (problem || !who.parties) throw apiError(400, problem ?? NO_PAYER);
  if (values.recipientId && !who.parties.recipients.some((party) => party.id === values.recipientId)) throw apiError(400, "Choose the paying company before creating the proposal.");
  void editingId;
  const amounts = new Map(orders.flatMap((co) => (co ? [[co.id, Number(coAmountOf(co) ?? 0)] as const] : [])));
  return proposalInput({ ...values, orderIds }, who.parties, amounts);
}

export async function createProposal(db: Db, userId: string, projectId: string, values: Values): Promise<z.input<typeof ProposalRow>> {
  await projectOf(db, projectId);
  const viewer = await orderViewer(db, userId, projectId);
  const input = await checked(db, projectId, viewer, values, null);
  const created = await createProposalWith(db, { projectId, orgId: viewer.orgId, userId, input });
  const saved = await loadProposal(db, created.id);
  if (!saved) throw apiError(500, "The quote was not saved. Please try again.");
  return proposalRow(saved);
}

export async function updateProposal(db: Db, userId: string, proposalId: string, values: Values): Promise<z.input<typeof ProposalRow>> {
  const { proposal, viewer } = await ownProposal(db, userId, proposalId);
  const input = await checked(db, proposal.project_id, viewer, values, proposal.id);
  await updateProposalWith(db, proposal.id, input);
  const saved = await loadProposal(db, proposal.id);
  if (!saved) throw apiError(404, "Quote not found");
  return proposalRow(saved);
}

/** The card's own two steps (draft → sent → accepted), plus declined for a sent quote. */
export async function setProposalStatus(db: Db, userId: string, proposalId: string, status: ProposalStatus): Promise<z.input<typeof ProposalRow>> {
  const { proposal } = await ownProposal(db, userId, proposalId);
  const allowed = (proposal.status === "draft" && status === "sent") || (proposal.status === "sent" && (status === "accepted" || status === "declined"));
  if (!allowed) throw apiError(409, "This quote has moved on. Pull down to refresh.");
  await setProposalStatusWith(db, proposal.id, status);
  const saved = await loadProposal(db, proposal.id);
  if (!saved) throw apiError(404, "Quote not found");
  return proposalRow(saved);
}

export async function deleteProposal(db: Db, userId: string, proposalId: string): Promise<void> {
  const { proposal } = await ownProposal(db, userId, proposalId);
  await deleteProposalWith(db, proposal.id);
  const still = await loadProposal(db, proposal.id);
  if (still) throw apiError(403, "Your account isn't allowed to delete this quote.");
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

/** The quote's PDF from the website's own generator, as bytes the phone can open or share. */
export async function proposalPdf(db: Db, userId: string, proposalId: string): Promise<z.input<typeof ProposalPdf>> {
  const { proposal } = await ownProposal(db, userId, proposalId);
  const made = await db.functions.invoke("generate-proposal-pdf", { body: { proposal_id: proposal.id } });
  const file = made.data as unknown;
  if (made.error || !(file instanceof Blob)) {
    console.error("Quote PDF was not generated:", made.error?.message ?? typeof file);
    throw apiError(502, "The PDF couldn't be made right now. Try again in a moment.");
  }
  return { fileName: `Quote-${proposal.proposal_number}.pdf`, base64: toBase64(new Uint8Array(await file.arrayBuffer())) };
}

/** The website's AI intro paragraph for the chosen work orders. */
export async function proposalSummary(db: Db, orderIds: string[], scopeType: string): Promise<string> {
  const written = await db.functions.invoke("proposal-ai-summary", { body: { co_ids: orderIds, scope_type: scopeType } });
  const summary = (written.data as { summary?: unknown } | null)?.summary;
  if (written.error || typeof summary !== "string" || !summary.trim()) {
    console.error("Quote summary was not written:", written.error?.message ?? written.data);
    throw apiError(502, "Could not write the summary. Try again in a moment.");
  }
  return summary;
}
