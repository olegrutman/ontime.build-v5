import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import {
  emailRecipients,
  monthPeriod,
  type PurchaseOrderEmailInput,
  type PurchaseOrderInvoiceForm,
  type PurchaseOrderInvoiceInput,
  type PurchaseOrderInvoiceResult,
  type PurchaseOrderPdf,
} from "@/lib/api-schemas/purchase-order-extras";
import { refusal } from "@/lib/phone-orders.server";
import { loadPurchaseOrder } from "@/lib/phone-purchase-orders.server";
import {
  allocateSupplierInvoiceNumber,
  gcBillingTotals,
  loadGcBillingContracts,
  saveGcInvoiceFromPO,
  saveSupplierInvoiceFromPO,
  suggestGcInvoiceNumber,
  supplierInvoiceTotals,
} from "@/lib/poInvoiceBuild";

type Db = SupabaseClient<Database>;

const money = (amount: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);

/** What the document sender answered when it refused, in its own words. */
async function senderProblem(error: unknown): Promise<string | null> {
  const context = (error as { context?: unknown } | null)?.context;
  if (!(context instanceof Response)) return null;
  try {
    const body = (await context.clone().json()) as { error?: unknown };
    return typeof body.error === "string" ? body.error : null;
  } catch {
    return null;
  }
}

/**
 * The purchase order as a PDF from the website's own document maker, without prices for a company that may not see
 * them, as bytes the phone can open or share.
 */
export async function purchaseOrderPdf(db: Db, userId: string, id: string, site: string): Promise<z.input<typeof PurchaseOrderPdf>> {
  const loaded = await loadPurchaseOrder(db, userId, id, site);
  const made = await db.functions.invoke("send-po-documents", { body: { po_id: loaded.po.id, documents_only: true, include_prices: loaded.canView } });
  const file = made.data as { file_name?: unknown; pdf_base64?: unknown } | null;
  if (made.error || typeof file?.pdf_base64 !== "string") {
    console.error("Purchase order PDF was not made:", made.error?.message ?? "no file");
    throw apiError(502, "The PDF couldn't be made right now. Try again in a moment.");
  }
  return { fileName: typeof file.file_name === "string" ? file.file_name : `${loaded.po.po_number}.pdf`, base64: file.pdf_base64 };
}

/** Emails the order's PDF and spreadsheet links to the typed addresses through the website's own sender. */
export async function emailPurchaseOrder(db: Db, userId: string, input: z.output<typeof PurchaseOrderEmailInput>, site: string): Promise<{ message: string }> {
  const loaded = await loadPurchaseOrder(db, userId, input.id, site);
  const { list, problem } = emailRecipients(input.recipients);
  if (problem) throw apiError(400, problem);
  const sent = await db.functions.invoke("send-po-documents", {
    body: { po_id: loaded.po.id, recipients: list, include_prices: loaded.canView, ...(input.message ? { message: input.message } : {}) },
  });
  const answer = sent.data as { error?: unknown; sent?: unknown; failed?: unknown } | null;
  if (sent.error || typeof answer?.error === "string") {
    const said = typeof answer?.error === "string" ? answer.error : await senderProblem(sent.error);
    console.error("Purchase order email was not sent:", said ?? sent.error?.message);
    throw apiError(said && /recipient|email/i.test(said) ? 400 : 502, said && /recipient|email/i.test(said) ? said : "The purchase order couldn't be emailed. Try again in a moment.");
  }
  const failed = Array.isArray(answer?.failed) ? answer.failed.length : 0;
  const count = Array.isArray(answer?.sent) ? answer.sent.length : list.length - failed;
  if (count === 0) throw apiError(502, "The purchase order couldn't be emailed. Try again in a moment.");
  return { message: `Purchase order sent to ${count} recipient${count === 1 ? "" : "s"}${failed ? `; ${failed} couldn't be sent` : ""}` };
}

const GONE = "This purchase order can't be invoiced from here. It may already have an invoice.";
const HIDDEN = "Pricing on this purchase order is managed by another company, so it can't be invoiced from your account.";

/** What the website's invoice dialog for this order shows before anything is saved. */
export async function loadPurchaseOrderInvoiceForm(db: Db, userId: string, id: string, site: string, now: Date): Promise<z.input<typeof PurchaseOrderInvoiceForm>> {
  const loaded = await loadPurchaseOrder(db, userId, id, site);
  const { po, lines, me } = loaded;
  const kind = loaded.invoiceKind;
  if (!kind || !po.project_id) throw apiError(409, GONE);
  if (!loaded.canView) throw apiError(403, HIDDEN);
  const out = lines.map((line) => ({ id: line.id, description: line.description, quantity: line.quantity, total: line.line_total || 0 }));
  const period = monthPeriod(now.toISOString().slice(0, 10));
  const base = { poNumber: po.po_number, projectId: po.project_id, lines: out, period };

  if (kind === "supplier") {
    const t = supplierInvoiceTotals(po, lines);
    return {
      ...base,
      kind,
      title: `Create Invoice — ${po.po_number}`,
      intro: "Create a draft invoice for this delivered Purchase Order.",
      subtotalLabel: "Subtotal",
      subtotal: t.subtotal,
      tax: t.tax > 0 ? { percent: t.taxPercent, amount: t.tax } : null,
      contracts: [],
      blocked: null,
    };
  }

  const contracts = await loadGcBillingContracts(db, po.project_id, me.orgId);
  const numbered = await Promise.all(contracts.map((contract) => suggestGcInvoiceNumber(db, po.project_id!, contract)));
  return {
    ...base,
    kind,
    title: `Bill to General Contractor — ${po.po_number}`,
    intro: "Create a draft invoice from this priced Purchase Order to bill the General Contractor.",
    subtotalLabel: "Supplier Subtotal",
    subtotal: gcBillingTotals(lines, { type: "percent", value: 0 }, 0).supplierSubtotal,
    tax: null,
    contracts: contracts.map((contract, i) => ({
      id: contract.id,
      label: `${contract.from_org_name ?? "Your company"} → ${contract.to_org_name ?? "General Contractor"} — ${money(contract.contract_sum)}`,
      retainagePercent: contract.retainage_percent || 0,
      suggestedNumber: numbered[i]!,
    })),
    blocked: contracts.length
      ? null
      : "No Subcontractor-to-General Contractor contract found for this project. A contract must exist before you can bill the General Contractor.",
  };
}

/** Saves the draft invoice the website's dialog would save for this order. */
export async function createPurchaseOrderInvoice(
  db: Db,
  userId: string,
  input: z.output<typeof PurchaseOrderInvoiceInput>,
  site: string,
): Promise<z.input<typeof PurchaseOrderInvoiceResult>> {
  const loaded = await loadPurchaseOrder(db, userId, input.id, site);
  const { po, lines, me } = loaded;
  const kind = loaded.invoiceKind;
  if (!kind || !po.project_id) throw apiError(409, GONE);
  if (!loaded.canView) throw apiError(403, HIDDEN);
  if (input.periodEnd < input.periodStart) throw apiError(400, "Period end must be on or after period start.");
  const base = { projectId: po.project_id, po, lines, periodStart: input.periodStart, periodEnd: input.periodEnd, userId };

  try {
    if (kind === "supplier") {
      const number = input.number ?? (await allocateSupplierInvoiceNumber(db, po.project_id));
      const saved = await saveSupplierInvoiceFromPO(db, { ...base, invoiceNumber: number });
      return { invoiceId: saved.id, number, message: "Invoice created" };
    }
    const contracts = await loadGcBillingContracts(db, po.project_id, me.orgId);
    const contract = input.contractId ? contracts.find((row) => row.id === input.contractId) : contracts.length === 1 ? contracts[0] : undefined;
    if (!contract) throw apiError(400, contracts.length > 1 ? "Choose the contract to bill on." : "No contract with the General Contractor was found for this project.");
    const markup = input.markup ?? { type: "percent" as const, value: 0 };
    if (markup.type === "percent" && markup.value > 100) throw apiError(400, "Markup can't be more than 100%.");
    const number = input.number ?? (await suggestGcInvoiceNumber(db, po.project_id, contract));
    const saved = await saveGcInvoiceFromPO(db, { ...base, invoiceNumber: number, contract, markup });
    return { invoiceId: saved.id, number, message: "Invoice created" };
  } catch (error) {
    if (error instanceof Error && "status" in error) throw error;
    throw refusal(error as never);
  }
}
