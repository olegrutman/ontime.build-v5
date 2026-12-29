import { z } from "zod/v4";

import {
  type MilestoneInput,
  type NewProposalInput,
  type ProposalParties,
  type ProposalScopeType,
  type ProposalWithDetails,
  PROPOSAL_SCOPE_OPTIONS,
  computeProposalTotals,
  formatProposalAddress,
  proposalRecipientId,
} from "../coProposals";

const money = (value: number) => `$${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** One saved quote as the website's "Quotes / proposals" card lists it. */
export const ProposalRow = z.object({
  id: z.uuid(),
  number: z.string(),
  // "draft", "sent", "accepted" or "declined", and the word shown for it.
  status: z.string(),
  statusLabel: z.string(),
  title: z.string(),
  items: z.number(),
  client: z.string(),
  // "50% / 50%" or "$1,000.00 / $2,500.00"; null without a payment schedule.
  schedule: z.string().nullable(),
  total: z.number(),
  // The next status the button offers and its words ("Mark sent", "Accepted"); null when there is none.
  next: z.object({ status: z.string(), label: z.string() }).nullable(),
});

export const ProjectProposals = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  proposals: z.array(ProposalRow),
  // Why a new quote can't be started here; null when it can.
  blocked: z.string().nullable(),
});

const Milestone = z.object({
  label: z.string().max(120),
  due: z.string().max(200).optional(),
  basis: z.enum(["percent", "amount"]),
  percent: z.number().min(0).max(100),
  amount: z.number().min(0).max(100_000_000),
});

const Scope = z.enum(["labor_only", "labor_materials", "labor_materials_equipment"]);

/** A quote as the builder holds it. Amounts never travel from the phone: the server prices each order. */
export const ProposalValues = z.object({
  orderIds: z.array(z.uuid()).min(1).max(60),
  title: z.string().max(200),
  intro: z.string().max(4000),
  validityDays: z.number().int().min(1).max(3650),
  paymentTerms: z.string().max(500),
  markupPercent: z.number().min(0).max(1000),
  taxPercent: z.number().min(0).max(100),
  recipientId: z.uuid().optional(),
  clientName: z.string().max(200),
  clientCompany: z.string().max(200),
  clientEmail: z.string().max(200),
  clientPhone: z.string().max(60),
  clientAddress: z.string().max(400),
  siteAddress: z.string().max(400),
  scopeNotes: z.string().max(4000),
  exclusions: z.string().max(4000),
  termsText: z.string().max(8000),
  depositNote: z.string().max(500),
  scopeType: Scope,
  showNumbers: z.boolean(),
  milestones: z.array(Milestone).max(20),
});

export const CreateProposalInput = ProposalValues.extend({ id: z.string() });
export const UpdateProposalInput = ProposalValues.extend({ id: z.uuid() });

/** Everything the quote builder is drawn from: who it is from and to, the work orders that can go in it, and the saved quote when editing. */
export const ProposalForm = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  // The saved quote's number when editing; null for a new one.
  number: z.string().nullable(),
  issuer: z.object({ name: z.string(), address: z.string(), phone: z.string().nullable() }),
  recipients: z.array(z.object({ id: z.uuid(), name: z.string(), address: z.string(), phone: z.string().nullable() })),
  // A General Contractor addresses the owner; the note explains when no owner details are recorded.
  ownerNote: z.string().nullable(),
  orders: z.array(
    z.object({
      id: z.uuid(),
      number: z.string(),
      title: z.string(),
      location: z.string().nullable(),
      description: z.string().nullable(),
      scope: z.array(z.string()),
      amount: z.number(),
      materials: z.boolean(),
      equipment: z.boolean(),
      // The quote this order is already in, "PROP-…-002"; null when it is in none.
      inQuote: z.string().nullable(),
    }),
  ),
  scopeOptions: z.array(z.object({ value: z.string(), label: z.string() })),
  standardTerms: z.string(),
  values: ProposalValues.extend({ orderIds: z.array(z.uuid()) }),
  // Why a quote can't be saved on this project; null when it can.
  blocked: z.string().nullable(),
});

export const ProposalPdf = z.object({ fileName: z.string(), base64: z.string() });

// ─── Rules ───────────────────────────────────────────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = { draft: "Draft", sent: "Sent", accepted: "Accepted", declined: "Declined" };

export function proposalRow(proposal: ProposalWithDetails): z.input<typeof ProposalRow> {
  const milestones = proposal.milestones ?? [];
  return {
    id: proposal.id,
    number: proposal.proposal_number,
    status: proposal.status,
    statusLabel: STATUS_LABEL[proposal.status] ?? "Other",
    title: proposal.title,
    items: (proposal.items ?? []).length,
    client: proposal.client_company || proposal.client_name || "No client set",
    schedule: milestones.length ? milestones.map((m) => (m.basis === "percent" ? `${Number(m.percent)}%` : money(Number(m.amount)))).join(" / ") : null,
    total: Number(proposal.total ?? 0),
    next: proposal.status === "draft" ? { status: "sent", label: "Mark sent" } : proposal.status === "sent" ? { status: "accepted", label: "Accepted" } : null,
  };
}

type Values = z.infer<typeof ProposalValues>;

/** The builder's starting answers for a new quote, as the website pre-fills them from the project's parties. */
export function startingProposalValues(parties: ProposalParties): z.input<typeof ProposalForm>["values"] {
  const values: z.input<typeof ProposalForm>["values"] = {
    orderIds: [],
    title: "Proposal",
    intro: "",
    validityDays: 30,
    paymentTerms: "",
    markupPercent: 0,
    taxPercent: 0,
    clientName: "",
    clientCompany: "",
    clientEmail: "",
    clientPhone: "",
    clientAddress: "",
    siteAddress: formatProposalAddress(parties.site_address),
    scopeNotes: "",
    exclusions: "",
    termsText: "",
    depositNote: "",
    scopeType: "labor_materials_equipment",
    showNumbers: true,
    milestones: [],
  };
  const only = parties.recipients.length === 1 ? parties.recipients[0] : undefined;
  if (only) {
    values.recipientId = only.id;
    values.clientCompany = only.name;
    values.clientAddress = formatProposalAddress(only.address);
    values.clientPhone = only.phone ?? "";
  } else if (parties.issuer.type === "GC") {
    const owner = parties.owner;
    values.clientName = String(owner?.["name"] ?? owner?.["full_name"] ?? "");
    values.clientCompany = String(owner?.["company"] ?? owner?.["company_name"] ?? "");
    values.clientEmail = String(owner?.["email"] ?? parties.owner_email ?? "");
    values.clientPhone = String(owner?.["phone"] ?? "");
    values.clientAddress = formatProposalAddress(owner?.["address"]);
  }
  return values;
}

export function savedProposalValues(proposal: ProposalWithDetails): z.input<typeof ProposalForm>["values"] {
  return {
    orderIds: proposal.items.map((item) => item.change_order_id),
    title: proposal.title ?? "Proposal",
    intro: proposal.intro ?? "",
    validityDays: Number(proposal.validity_days ?? 30),
    paymentTerms: proposal.payment_terms ?? "",
    markupPercent: Number(proposal.markup_percent ?? 0),
    taxPercent: Number(proposal.tax_percent ?? 0),
    ...(proposal.recipient_org_id ? { recipientId: proposal.recipient_org_id } : {}),
    clientName: proposal.client_name ?? "",
    clientCompany: proposal.client_company ?? "",
    clientEmail: proposal.client_email ?? "",
    clientPhone: proposal.client_phone ?? "",
    clientAddress: proposal.client_address ?? "",
    siteAddress: proposal.site_address ?? "",
    scopeNotes: proposal.scope_notes ?? "",
    exclusions: proposal.exclusions ?? "",
    termsText: proposal.terms_text ?? "",
    depositNote: proposal.deposit_note ?? "",
    scopeType: PROPOSAL_SCOPE_OPTIONS.some((option) => option.value === proposal.scope_type) ? proposal.scope_type : "labor_materials_equipment",
    showNumbers: proposal.show_wo_numbers ?? true,
    milestones: proposal.milestones.map((m) => ({
      label: m.label,
      ...(m.due_trigger ? { due: m.due_trigger } : {}),
      basis: m.basis === "amount" ? ("amount" as const) : ("percent" as const),
      percent: Number(m.percent) || 0,
      amount: Number(m.amount) || 0,
    })),
  };
}

/** The phone's answers as the website builder's own save input, with every amount taken from the server's prices. */
export function proposalInput(values: Values, parties: ProposalParties, amounts: ReadonlyMap<string, number>): NewProposalInput {
  const milestones: MilestoneInput[] = values.milestones
    .filter((m) => m.label.trim() || m.percent || m.amount)
    .map((m) => ({ label: m.label, due_trigger: m.due ?? null, basis: m.basis, percent: m.percent, amount: m.amount }));
  return {
    title: values.title.trim() || "Proposal",
    intro: values.intro.trim() || null,
    validity_days: values.validityDays || 30,
    payment_terms: values.paymentTerms.trim() || null,
    markup_percent: values.markupPercent,
    tax_percent: values.taxPercent,
    recipient_org_id: proposalRecipientId(parties, values.recipientId, values.clientCompany),
    client_name: values.clientName,
    client_company: values.clientCompany,
    client_email: values.clientEmail,
    client_phone: values.clientPhone,
    client_address: values.clientAddress,
    site_address: values.siteAddress,
    scope_notes: values.scopeNotes,
    exclusions: values.exclusions,
    terms_text: values.termsText,
    deposit_note: values.depositNote,
    scope_type: values.scopeType as ProposalScopeType,
    show_wo_numbers: values.showNumbers,
    items: values.orderIds.map((id) => ({ change_order_id: id, amount: amounts.get(id) ?? 0 })),
    milestones,
  };
}

export { computeProposalTotals };
