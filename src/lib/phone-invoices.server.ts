import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database, TablesUpdate } from "@/integrations/supabase/types";
import { INVOICE_NO_PERMISSION, type InvoiceStatusCode, changeInvoiceStatusWith } from "@/lib/invoiceStatusChange";

import { apiError } from "./api-route";
import { refusal } from "./phone-orders.server";
import {
  documentLink,
  invoiceActions,
  type InvoiceDetail,
  type InvoiceParties,
  invoiceSides,
  invoiceVisible,
  paymentDay,
  paymentEventLabel,
} from "./api-schemas/invoices";
import { invoiceSenderActions } from "./api-schemas/invoice-create";
import { toIso } from "./api-schemas/today";
import { siteUrl } from "./api-site";

type Db = SupabaseClient<Database>;
type Detail = z.input<typeof InvoiceDetail>;

const notEmpty = (value: string | null | undefined) => (value && value.trim() ? value.trim() : null);

export async function myOrgIds(supabase: Db, userId: string): Promise<string[]> {
  const roles = await supabase.from("user_org_roles").select("organization_id").eq("user_id", userId);
  if (roles.error) throw roles.error;
  return [...new Set(roles.data.map((row) => row.organization_id))];
}

/**
 * Who issued each invoice and who pays it: the two companies of its agreement, or for a supplier's
 * purchase-order invoice the supplier and the company (or companies) buying.
 */
export async function invoiceParties(
  supabase: Db,
  invoices: readonly { id: string; contract_id: string | null; po_id: string | null }[],
): Promise<Map<string, InvoiceParties>> {
  const contractIds = [...new Set(invoices.map((row) => row.contract_id).filter((id): id is string => !!id))];
  const poIds = [...new Set(invoices.filter((row) => !row.contract_id).map((row) => row.po_id).filter((id): id is string => !!id))];
  const [contracts, orders] = await Promise.all([
    contractIds.length
      ? supabase.from("project_contracts").select("id, from_org_id, to_org_id").in("id", contractIds)
      : Promise.resolve({ data: [], error: null }),
    poIds.length
      ? supabase.from("purchase_orders").select("id, organization_id, pricing_owner_org_id, supplier_id").in("id", poIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (contracts.error) throw contracts.error;
  if (orders.error) throw orders.error;
  const supplierIds = [...new Set(orders.data.map((row) => row.supplier_id).filter((id): id is string => !!id))];
  const suppliers = supplierIds.length
    ? await supabase.from("suppliers").select("id, organization_id").in("id", supplierIds)
    : { data: [], error: null };
  if (suppliers.error) throw suppliers.error;

  const contractById = new Map(contracts.data.map((row) => [row.id, row]));
  const orderById = new Map(orders.data.map((row) => [row.id, row]));
  const supplierOrg = new Map(suppliers.data.map((row) => [row.id, row.organization_id]));
  const parties = new Map<string, InvoiceParties>();
  for (const invoice of invoices) {
    const contract = invoice.contract_id ? contractById.get(invoice.contract_id) : undefined;
    const order = !invoice.contract_id && invoice.po_id ? orderById.get(invoice.po_id) : undefined;
    if (contract) {
      parties.set(invoice.id, { issuer: contract.from_org_id, payers: contract.to_org_id ? [contract.to_org_id] : [] });
    } else if (order) {
      parties.set(invoice.id, {
        issuer: order.supplier_id ? (supplierOrg.get(order.supplier_id) ?? null) : null,
        // The company that owns the pricing pays; the ordering company may act for it.
        payers: [...new Set([order.pricing_owner_org_id, order.organization_id].filter((id): id is string => !!id))],
      });
    } else {
      parties.set(invoice.id, { issuer: null, payers: [] });
    }
  }
  return parties;
}

export interface LoadedInvoice {
  detail: Detail;
  projectId: string;
  revisionCount: number | null;
}

/** One invoice as the caller may see it, with what they may do with it from the phone. */
export async function loadInvoice(supabase: Db, userId: string, request: Request, id: string): Promise<LoadedInvoice> {
  const [invoice, orgIds] = await Promise.all([
    supabase
      .from("invoices")
      .select(
        "id, invoice_number, status, project_id, contract_id, po_id, created_by, revision_count, total_amount, subtotal, retainage_amount, billing_period_start, billing_period_end, submitted_at, approved_at, notes, rejection_reason, void_reason, payment_sent_at, payment_sent_method, payment_sent_reference, payment_sent_note, paid_at, payment_method, payment_reference, payment_note, invoice_pdf_url, invoice_pdf_generated_at",
      )
      .eq("id", id)
      .maybeSingle(),
    myOrgIds(supabase, userId),
  ]);
  if (invoice.error) throw invoice.error;
  const row = invoice.data;
  if (!row) throw apiError(404, "Invoice not found");

  const parties = (await invoiceParties(supabase, [row])).get(row.id) ?? { issuer: null, payers: [] };
  const sides = invoiceSides(parties, orgIds);
  if (!invoiceVisible(row.status, sides.isIssuer, sides.isPayer)) throw apiError(404, "Invoice not found");

  const [project, lines, events] = await Promise.all([
    supabase.from("projects").select("id, name").eq("id", row.project_id).maybeSingle(),
    supabase
      .from("invoice_line_items")
      .select("id, description, current_billed, line_notes, rejection_reason, sort_order, sov_item_id, source_co_id")
      .eq("invoice_id", row.id)
      .order("sort_order", { ascending: true })
      .order("id"),
    supabase
      .from("invoice_payment_events")
      .select("id, event_type, actor_org_id, payment_date, method, reference, note, reason, created_at")
      .eq("invoice_id", row.id)
      .order("created_at", { ascending: true })
      .order("id"),
  ]);
  if (project.error) throw project.error;
  if (lines.error) throw lines.error;
  if (events.error) throw events.error;

  const companyIds = [...new Set([parties.issuer, ...parties.payers, ...events.data.map((event) => event.actor_org_id)].filter((value): value is string => !!value))];
  const companies = companyIds.length
    ? await supabase.from("organizations").select("id, name").in("id", companyIds)
    : { data: [], error: null };
  if (companies.error) throw companies.error;
  const companyName = new Map(companies.data.map((entry) => [entry.id, entry.name]));
  const name = (orgId: string | null | undefined) => (orgId ? (companyName.get(orgId) ?? null) : null);

  const detail: Detail = {
    id: row.id,
    number: row.invoice_number,
    status: row.status,
    projectId: row.project_id,
    projectName: project.data?.name ?? "Project",
    fromCompany: name(parties.issuer),
    toCompany: name(parties.payers[0]),
    sentByMe: sides.isIssuer,
    receivedByMe: sides.isPayer,
    total: Number(row.total_amount ?? 0),
    subtotal: row.subtotal == null ? null : Number(row.subtotal),
    retainage: row.retainage_amount == null ? null : Number(row.retainage_amount),
    periodStart: row.billing_period_start,
    periodEnd: row.billing_period_end,
    submittedAt: toIso(row.submitted_at),
    approvedAt: toIso(row.approved_at),
    notes: notEmpty(row.notes),
    rejectionReason: row.status === "REJECTED" ? notEmpty(row.rejection_reason) : null,
    voidReason: row.status === "VOIDED" ? notEmpty(row.void_reason) : null,
    paymentSent: row.payment_sent_at
      ? {
          date: paymentDay(row.payment_sent_at),
          method: notEmpty(row.payment_sent_method),
          reference: notEmpty(row.payment_sent_reference),
          note: notEmpty(row.payment_sent_note),
        }
      : null,
    paymentReceived:
      row.status === "PAID"
        ? { date: paymentDay(row.paid_at), method: notEmpty(row.payment_method), reference: notEmpty(row.payment_reference), note: notEmpty(row.payment_note) }
        : null,
    lines: lines.data.map((line) => ({
      id: line.id,
      description: line.description,
      amount: Number(line.current_billed ?? 0),
      note: notEmpty(line.line_notes),
      rejectionReason: notEmpty(line.rejection_reason),
    })),
    history: events.data.map((event) => ({
      id: event.id,
      label: paymentEventLabel(event.event_type),
      at: toIso(event.created_at),
      company: name(event.actor_org_id),
      payment: { date: paymentDay(event.payment_date), method: notEmpty(event.method), reference: notEmpty(event.reference), note: notEmpty(event.note) },
      reason: notEmpty(event.reason),
    })),
    documentUrl: documentLink(row.invoice_pdf_url, row.invoice_pdf_generated_at),
    actions: {
      ...invoiceActions({ status: row.status, paymentSent: !!row.payment_sent_at, lineCount: lines.data.length, ...sides }),
      ...invoiceSenderActions({
        status: row.status,
        isIssuer: sides.isIssuer,
        createdByMe: row.created_by === userId,
        hasSovLines: lines.data.some((line) => !!line.sov_item_id),
        hasOrderLines: lines.data.some((line) => !!line.source_co_id),
      }),
    },
    url: `${siteUrl(request)}/project/${row.project_id}/invoices?invoice=${row.id}`,
  };
  return { detail, projectId: row.project_id, revisionCount: row.revision_count };
}

/** Billed-to-date on the Schedule of Values follows every invoice decision, as on the website. */
export async function refreshBilling(supabase: Db, projectId: string): Promise<void> {
  const totals = await supabase.rpc("update_sov_billing_totals", { p_project_id: projectId });
  if (totals.error) console.warn("Billing totals were not refreshed:", totals.error.message);
}

/** A sender's own status change, refused in plain words when the invoice moved on or the account may not make it. */
export async function senderStatusChange(
  supabase: Db,
  userId: string,
  invoice: LoadedInvoice,
  change: { status: InvoiceStatusCode; from: InvoiceStatusCode; fields: TablesUpdate<"invoices"> },
): Promise<void> {
  try {
    await changeInvoiceStatusWith(supabase, {
      invoiceId: invoice.detail.id,
      invoiceNumber: invoice.detail.number,
      projectId: invoice.projectId,
      userId,
      status: change.status,
      from: change.from,
      fields: change.fields,
    });
  } catch (error) {
    if (error instanceof Error && error.message === INVOICE_NO_PERMISSION) throw apiError(409, "This invoice changed or your account can't change it. Refresh and try again.");
    throw refusal(error as { message?: string; code?: string });
  }
}
