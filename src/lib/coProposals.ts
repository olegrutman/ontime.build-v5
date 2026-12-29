import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';

/**
 * Quotes / proposals: the totals, the checks before a save and the saves themselves, written against
 * whichever database client the caller holds. The website's quote builder and list (through the
 * useCOProposals hooks) and the phone's proposal routes both run them, so a quote saved in the app is
 * the record the website would have saved.
 */
type Db = SupabaseClient<Database>;

export type ProposalStatus = 'draft' | 'sent' | 'accepted' | 'declined';
export type ProposalScopeType = 'labor_only' | 'labor_materials' | 'labor_materials_equipment';
export type MilestoneBasis = 'percent' | 'amount';

export interface COProposal {
  id: string;
  project_id: string;
  org_id: string;
  proposal_number: string;
  title: string;
  intro: string | null;
  validity_days: number;
  payment_terms: string | null;
  markup_percent: number;
  tax_percent: number;
  subtotal: number;
  total: number;
  status: ProposalStatus;
  perspective: string;
  created_by_user_id: string;
  sent_at: string | null;
  accepted_at: string | null;
  declined_at: string | null;
  created_at: string;
  updated_at: string;
  /* Quote fields */
  recipient_org_id: string | null;
  client_name: string | null;
  client_company: string | null;
  client_email: string | null;
  client_phone: string | null;
  client_address: string | null;
  site_address: string | null;
  scope_notes: string | null;
  exclusions: string | null;
  terms_text: string | null;
  deposit_note: string | null;
  scope_type: ProposalScopeType;
  show_wo_numbers: boolean;
}

export interface COProposalItem {
  id: string;
  proposal_id: string;
  change_order_id: string;
  sort_order: number;
  amount_snapshot: number;
}

export interface COProposalMilestone {
  id: string;
  proposal_id: string;
  sort_order: number;
  label: string;
  due_trigger: string | null;
  basis: MilestoneBasis;
  percent: number;
  amount: number;
}

export interface MilestoneInput {
  label: string;
  due_trigger?: string | null | undefined;
  basis: MilestoneBasis;
  percent: number;
  amount: number;
}

export interface QuoteFields {
  recipient_org_id?: string | null | undefined;
  client_name?: string | null | undefined;
  client_company?: string | null | undefined;
  client_email?: string | null | undefined;
  client_phone?: string | null | undefined;
  client_address?: string | null | undefined;
  site_address?: string | null | undefined;
  scope_notes?: string | null | undefined;
  exclusions?: string | null | undefined;
  terms_text?: string | null | undefined;
  deposit_note?: string | null | undefined;
  tax_percent?: number | undefined;
  scope_type?: ProposalScopeType | undefined;
  show_wo_numbers?: boolean | undefined;
}

export interface NewProposalInput extends QuoteFields {
  title: string;
  intro?: string | null | undefined;
  validity_days: number;
  payment_terms?: string | null | undefined;
  markup_percent: number;
  perspective?: 'upstream' | 'downstream' | undefined;
  items: { change_order_id: string; amount: number }[];
  milestones?: MilestoneInput[] | undefined;
}

export type ProposalWithDetails = COProposal & {
  items: COProposalItem[];
  milestones: COProposalMilestone[];
};

export type ProposalParty = { id: string; name: string; type: string; logo_url: string | null; address: unknown; phone: string | null };
export type ProposalParties = { issuer: ProposalParty; recipients: ProposalParty[]; owner: Record<string, unknown> | null; owner_email: string | null; site_address: unknown; project_name: string };

export const PROPOSAL_SCOPE_OPTIONS: { value: ProposalScopeType; label: string }[] = [
  { value: 'labor_only', label: 'Labor only' },
  { value: 'labor_materials', label: 'Labor + materials' },
  { value: 'labor_materials_equipment', label: 'Labor + materials + equipment' },
];

export const DEFAULT_PROPOSAL_TERMS = `Work is performed per the scope described above. Concealed conditions, code-required upgrades, or owner-directed changes are handled by written change order before work proceeds.
Schedule commences upon written acceptance and access to the work area.
Permits, engineering, and testing fees are billed at cost unless stated otherwise.`;

const SELECT = '*, items:co_proposal_items(*), milestones:co_proposal_milestones(*)';

export function formatProposalAddress(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  const a = value as Record<string, unknown>;
  return [a["street"] ?? a["line1"] ?? a["address"], a["city"], a["state"], a["zip"] ?? a["postal_code"]].filter(Boolean).join(', ');
}

/** Subtotal → markup → tax roll-up used by the builder, list and PDF. */
export function computeProposalTotals(
  amounts: number[],
  markupPercent: number,
  taxPercent: number,
) {
  const subtotal = amounts.reduce((s, a) => s + Number(a || 0), 0);
  const markupAmount = (subtotal * (Number(markupPercent) || 0)) / 100;
  const taxable = subtotal + markupAmount;
  const taxAmount = (taxable * (Number(taxPercent) || 0)) / 100;
  return { subtotal, markupAmount, taxAmount, total: taxable + taxAmount };
}

export function milestoneAmount(m: MilestoneInput | COProposalMilestone, total: number) {
  return m.basis === 'percent'
    ? (total * (Number(m.percent) || 0)) / 100
    : Number(m.amount) || 0;
}

/** What the work orders carry decides the default for "what this proposal includes". */
export function defaultProposalScope(kinds: { materials: boolean; equipment: boolean }): ProposalScopeType {
  return kinds.equipment ? 'labor_materials_equipment' : kinds.materials ? 'labor_materials' : 'labor_only';
}

export function proposalScopeWarning(scopeType: ProposalScopeType | null, kinds: { materials: boolean; equipment: boolean } | null | undefined): string | null {
  if (!scopeType || !kinds) return null;
  if (scopeType === 'labor_only' && (kinds.materials || kinds.equipment)) {
    return 'Some work orders include material or equipment lines, but this proposal says labor only. Those lines will be left off the PDF.';
  }
  if (scopeType === 'labor_materials' && kinds.equipment) return 'Some work orders include equipment, but this proposal does not include equipment.';
  return null;
}

/** The paying company a quote is saved against; null for a General Contractor, whose client is the owner. */
export function proposalRecipientId(parties: ProposalParties | null | undefined, recipientId: string | null | undefined, clientCompany: string): string | null {
  if (!parties || parties.issuer.type === 'GC') return null;
  return recipientId || parties.recipients.find(p => p.name === clientCompany)?.id || (parties.recipients.length === 1 ? parties.recipients[0]!.id : null);
}

/** Why a quote can't be saved yet, in the builder's own words; null when it can. */
export function proposalSaveProblem(input: {
  orderCount: number;
  scopeType: ProposalScopeType | null;
  clientName: string;
  clientCompany: string;
  parties: ProposalParties | null | undefined;
  partiesFailed?: boolean | undefined;
  recipientId: string | null | undefined;
  /** The bundled work orders, to catch two different paying companies in one quote. */
  orders: readonly { org_id: string; assigned_to_org_id?: string | null | undefined }[];
}): string | null {
  const { parties } = input;
  if (input.orderCount === 0) return 'Add at least one work order to the proposal.';
  if (!input.scopeType) return 'Choose what this proposal includes: labor only, or materials and equipment too.';
  if (!input.clientName.trim() && !input.clientCompany.trim()) return 'Add the client name or company this quote is addressed to.';
  if (!parties || input.partiesFailed || (parties.issuer.type !== 'GC' && !parties.recipients.length)) {
    return 'A project contract must identify the company that pays for this work.';
  }
  const selectedRecipient = input.recipientId || parties.recipients.find(p => p.name === input.clientCompany)?.id || (parties.recipients.length === 1 ? parties.recipients[0]!.id : undefined);
  if (parties.issuer.type !== 'GC' && !selectedRecipient) return 'Choose the paying company before creating the proposal.';
  const mixed = input.orders.some(co => co.org_id === parties.issuer.id && parties.issuer.type !== 'GC' && co.assigned_to_org_id && co.assigned_to_org_id !== selectedRecipient);
  if (mixed) return 'These work orders have different paying companies. Create a separate proposal for each recipient.';
  return null;
}

const sortDetails = (rows: ProposalWithDetails[]) =>
  rows.map(p => ({
    ...p,
    items: [...(p.items ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    milestones: [...(p.milestones ?? [])].sort((a, b) => a.sort_order - b.sort_order),
  }));

/** Each company sees its own proposals, including crew-to-subcontractor proposals. */
export async function loadProposals(db: Db, projectId: string, orgId: string): Promise<ProposalWithDetails[]> {
  const { data, error } = await db
    .from('co_proposals')
    .select(SELECT)
    .eq('project_id', projectId)
    .eq('org_id', orgId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return sortDetails((data ?? []) as unknown as ProposalWithDetails[]);
}

export async function loadProposal(db: Db, proposalId: string): Promise<ProposalWithDetails | null> {
  const { data, error } = await db.from('co_proposals').select(SELECT).eq('id', proposalId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return sortDetails([data as unknown as ProposalWithDetails])[0] ?? null;
}

export async function loadProposalParties(db: Db, projectId: string, orgId: string): Promise<ProposalParties> {
  const { data, error } = await db.rpc('proposal_parties', { _project_id: projectId, _org_id: orgId });
  if (error) throw error;
  return data as unknown as ProposalParties;
}

function quotePayload(input: QuoteFields) {
  const t = (v?: string | null) => (v && v.trim() ? v.trim() : null);
  return {
    recipient_org_id: input.recipient_org_id ?? null,
    client_name: t(input.client_name),
    client_company: t(input.client_company),
    client_email: t(input.client_email),
    client_phone: t(input.client_phone),
    client_address: t(input.client_address),
    site_address: t(input.site_address),
    scope_notes: t(input.scope_notes),
    exclusions: t(input.exclusions),
    terms_text: t(input.terms_text),
    deposit_note: t(input.deposit_note),
    tax_percent: Number(input.tax_percent || 0),
    scope_type: input.scope_type ?? 'labor_materials_equipment',
    show_wo_numbers: input.show_wo_numbers ?? true,
  };
}

async function writeChildren(
  db: Db,
  proposalId: string,
  items: NewProposalInput['items'],
  milestones: MilestoneInput[],
  total: number,
  replace: boolean,
) {
  if (replace) {
    await db.from('co_proposal_items').delete().eq('proposal_id', proposalId);
    await db.from('co_proposal_milestones').delete().eq('proposal_id', proposalId);
  }
  if (items.length > 0) {
    const { error } = await db.from('co_proposal_items').insert(
      items.map((it, idx) => ({
        proposal_id: proposalId,
        change_order_id: it.change_order_id,
        sort_order: idx,
        amount_snapshot: Number(it.amount || 0),
      })),
    );
    if (error) throw error;
  }
  if (milestones.length > 0) {
    const { error } = await db.from('co_proposal_milestones').insert(
      milestones.map((m, idx) => ({
        proposal_id: proposalId,
        sort_order: idx,
        label: m.label.trim() || `Payment ${idx + 1}`,
        due_trigger: m.due_trigger?.trim() || null,
        basis: m.basis,
        percent: m.basis === 'percent' ? Number(m.percent || 0) : 0,
        amount: milestoneAmount(m, total),
      })),
    );
    if (error) throw error;
  }
}

export async function createProposalWith(db: Db, args: { projectId: string; orgId: string; userId: string; input: NewProposalInput }): Promise<COProposal> {
  const { projectId, orgId, userId, input } = args;
  // Derive the next number from the highest existing one, not the row count:
  // counting breaks as soon as a proposal is deleted (duplicate number).
  const { data: existingNumbers } = await db.from('co_proposals').select('proposal_number').eq('project_id', projectId);
  const maxSeq = (existingNumbers ?? []).reduce((max: number, r: { proposal_number: string | null }) => {
    const n = parseInt(String(r.proposal_number ?? '').split('-').at(-1) ?? '0', 10);
    return Number.isFinite(n) && n > max ? n : max;
  }, 0);
  const proposalNumber = `PROP-${orgId.slice(0, 8).toUpperCase()}-${String(maxSeq + 1).padStart(3, '0')}`;
  const { subtotal, total } = computeProposalTotals(input.items.map(i => i.amount), input.markup_percent, input.tax_percent ?? 0);

  const { data: proposal, error } = await db
    .from('co_proposals')
    .insert({
      project_id: projectId,
      org_id: orgId,
      proposal_number: proposalNumber,
      title: input.title,
      intro: input.intro ?? null,
      validity_days: input.validity_days,
      payment_terms: input.payment_terms ?? null,
      markup_percent: input.markup_percent,
      subtotal,
      total,
      perspective: input.perspective ?? 'upstream',
      created_by_user_id: userId,
      ...quotePayload(input),
    })
    .select('*')
    .single();
  if (error) throw error;

  await writeChildren(db, proposal.id, input.items, input.milestones ?? [], total, false);
  return proposal as unknown as COProposal;
}

/** Edits a saved quote: cover, client, terms, bundled work orders and payment schedule. */
export async function updateProposalWith(db: Db, id: string, input: NewProposalInput): Promise<void> {
  const { subtotal, total } = computeProposalTotals(input.items.map(i => i.amount), input.markup_percent, input.tax_percent ?? 0);
  const { error } = await db
    .from('co_proposals')
    .update({
      title: input.title,
      intro: input.intro ?? null,
      validity_days: input.validity_days,
      payment_terms: input.payment_terms ?? null,
      markup_percent: input.markup_percent,
      subtotal,
      total,
      ...quotePayload(input),
    })
    .eq('id', id);
  if (error) throw error;
  await writeChildren(db, id, input.items, input.milestones ?? [], total, true);
}

export async function setProposalStatusWith(db: Db, id: string, status: ProposalStatus): Promise<void> {
  const stamps: Record<string, string | null> = {};
  if (status === 'sent') stamps["sent_at"] = new Date().toISOString();
  if (status === 'accepted') stamps["accepted_at"] = new Date().toISOString();
  if (status === 'declined') stamps["declined_at"] = new Date().toISOString();
  const { error } = await db.from('co_proposals').update({ status, ...stamps }).eq('id', id);
  if (error) throw error;
}

export async function deleteProposalWith(db: Db, id: string): Promise<void> {
  const { error } = await db.from('co_proposals').delete().eq('id', id);
  if (error) throw error;
}
