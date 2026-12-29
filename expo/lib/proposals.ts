import type { CreateProposalInput, GetProposalFormOutput, ListProjectProposalsOutput } from "./api.gen";

export type ProposalRow = ListProjectProposalsOutput["proposals"][number];
export type ProposalForm = GetProposalFormOutput;
export type ProposalOrder = ProposalForm["orders"][number];
export type Scope = CreateProposalInput["scopeType"];
export type Milestone = { label: string; due: string; basis: "percent" | "amount"; value: string };

/** The quote as the person is typing it; numbers stay text until it is saved. */
export interface ProposalDraft {
  orderIds: string[];
  title: string;
  intro: string;
  validityDays: string;
  paymentTerms: string;
  markup: string;
  tax: string;
  recipientId: string | null;
  clientName: string;
  clientCompany: string;
  clientEmail: string;
  clientPhone: string;
  clientAddress: string;
  siteAddress: string;
  scopeNotes: string;
  exclusions: string;
  termsText: string;
  depositNote: string;
  scopeType: Scope | null;
  showNumbers: boolean;
  milestones: Milestone[];
}

const num = (text: string) => {
  const value = Number(text.replace(/[$,%\s]/g, ""));
  return Number.isFinite(value) && value > 0 ? value : 0;
};
export const isScope = (value: string): value is Scope => value === "labor_only" || value === "labor_materials" || value === "labor_materials_equipment";

/** What the chosen work orders carry decides what a new quote says it includes. */
export function defaultScope(orders: ProposalOrder[]): Scope {
  return orders.some((order) => order.equipment) ? "labor_materials_equipment" : orders.some((order) => order.materials) ? "labor_materials" : "labor_only";
}

export function draftFromForm(form: ProposalForm): ProposalDraft {
  const values = form.values;
  return {
    orderIds: values.orderIds,
    title: values.title,
    intro: values.intro,
    validityDays: String(values.validityDays),
    paymentTerms: values.paymentTerms,
    markup: values.markupPercent ? String(values.markupPercent) : "",
    tax: values.taxPercent ? String(values.taxPercent) : "",
    recipientId: values.recipientId ?? null,
    clientName: values.clientName,
    clientCompany: values.clientCompany,
    clientEmail: values.clientEmail,
    clientPhone: values.clientPhone,
    clientAddress: values.clientAddress,
    siteAddress: values.siteAddress,
    scopeNotes: values.scopeNotes,
    exclusions: values.exclusions,
    termsText: values.termsText,
    depositNote: values.depositNote,
    // A saved quote keeps its answer; a new one waits for the work orders to be chosen.
    scopeType: form.number && isScope(values.scopeType) ? values.scopeType : null,
    showNumbers: values.showNumbers,
    milestones: values.milestones.map((m) => ({ label: m.label, due: m.due ?? "", basis: m.basis === "amount" ? ("amount" as const) : ("percent" as const), value: String(m.basis === "amount" ? m.amount : m.percent) })),
  };
}

export function chosenOrders(form: ProposalForm, draft: ProposalDraft): ProposalOrder[] {
  return draft.orderIds.flatMap((id) => form.orders.filter((order) => order.id === id));
}

export const scopeOf = (form: ProposalForm, draft: ProposalDraft): Scope => draft.scopeType ?? defaultScope(chosenOrders(form, draft));

/** Ticking a work order adds it at the end; unticking takes it out. */
export function toggleOrder(draft: ProposalDraft, id: string): ProposalDraft {
  return { ...draft, orderIds: draft.orderIds.includes(id) ? draft.orderIds.filter((entry) => entry !== id) : [...draft.orderIds, id] };
}

/** Choosing the paying company fills in its details, as on the website. */
export function chooseRecipient(form: ProposalForm, draft: ProposalDraft, id: string): ProposalDraft {
  const company = form.recipients.find((entry) => entry.id === id);
  if (!company) return draft;
  return { ...draft, recipientId: id, clientCompany: company.name, clientAddress: company.address, clientPhone: company.phone ?? "", clientName: "", clientEmail: "" };
}

/** Subtotal → markup → tax, the website's order. */
export function quoteTotals(form: ProposalForm, draft: ProposalDraft) {
  const subtotal = chosenOrders(form, draft).reduce((sum, order) => sum + order.amount, 0);
  const markupPercent = num(draft.markup);
  const taxPercent = num(draft.tax);
  const markup = (subtotal * markupPercent) / 100;
  const tax = ((subtotal + markup) * taxPercent) / 100;
  return { subtotal, markupPercent, markup, taxPercent, tax, total: subtotal + markup + tax };
}

export function milestoneAmount(milestone: Milestone, total: number): number {
  return milestone.basis === "percent" ? (total * num(milestone.value)) / 100 : num(milestone.value);
}

export function scopeWarning(form: ProposalForm, draft: ProposalDraft): string | null {
  const orders = chosenOrders(form, draft);
  const scope = scopeOf(form, draft);
  const materials = orders.some((order) => order.materials);
  const equipment = orders.some((order) => order.equipment);
  if (scope === "labor_only" && (materials || equipment)) return "Some work orders include material or equipment lines, but this proposal says labor only. Those lines will be left off the PDF.";
  if (scope === "labor_materials" && equipment) return "Some work orders include equipment, but this proposal does not include equipment.";
  return null;
}

/** Why the quote can't be saved yet, in the website builder's words; null when it can. */
export function draftProblem(form: ProposalForm, draft: ProposalDraft): string | null {
  if (chosenOrders(form, draft).length === 0) return "Add at least one work order to the proposal.";
  if (!draft.clientName.trim() && !draft.clientCompany.trim()) return "Add the client name or company this quote is addressed to.";
  if (form.recipients.length > 1 && !draft.recipientId && !form.recipients.some((entry) => entry.name === draft.clientCompany)) return "Choose the paying company before creating the proposal.";
  if (draft.milestones.some((milestone) => milestone.basis === "percent" && num(milestone.value) > 100)) return "A payment can't be more than 100% of the quote.";
  return null;
}

export function proposalValues(form: ProposalForm, draft: ProposalDraft): Omit<CreateProposalInput, "id"> {
  return {
    orderIds: chosenOrders(form, draft).map((order) => order.id),
    title: draft.title.trim() || "Proposal",
    intro: draft.intro.trim(),
    validityDays: Math.max(1, Math.round(num(draft.validityDays)) || 30),
    paymentTerms: draft.paymentTerms.trim(),
    markupPercent: num(draft.markup),
    taxPercent: Math.min(100, num(draft.tax)),
    ...(draft.recipientId ? { recipientId: draft.recipientId } : {}),
    clientName: draft.clientName.trim(),
    clientCompany: draft.clientCompany.trim(),
    clientEmail: draft.clientEmail.trim(),
    clientPhone: draft.clientPhone.trim(),
    clientAddress: draft.clientAddress.trim(),
    siteAddress: draft.siteAddress.trim(),
    scopeNotes: draft.scopeNotes.trim(),
    exclusions: draft.exclusions.trim(),
    termsText: draft.termsText.trim(),
    depositNote: draft.depositNote.trim(),
    scopeType: scopeOf(form, draft),
    showNumbers: draft.showNumbers,
    milestones: draft.milestones
      .filter((milestone) => milestone.label.trim() || num(milestone.value))
      .map((milestone) => ({
        label: milestone.label.trim(),
        ...(milestone.due.trim() ? { due: milestone.due.trim() } : {}),
        basis: milestone.basis,
        percent: milestone.basis === "percent" ? num(milestone.value) : 0,
        amount: milestone.basis === "amount" ? num(milestone.value) : 0,
      })),
  };
}

// The list hears about a quote saved, moved on or deleted on another screen and reloads when the person is back.
let stale = false;
export const markProposalsStale = () => void (stale = true);
export function takeProposalsStale(): boolean {
  const was = stale;
  stale = false;
  return was;
}
