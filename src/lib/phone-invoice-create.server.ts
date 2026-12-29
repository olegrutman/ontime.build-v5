import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import { type InvoiceBuilder, type InvoicePreview, type InvoiceSelectionInput, type SaveInvoiceInput, invoicePricingLabel } from "@/lib/api-schemas/invoice-create";
import { parseBillingDay, validateBillingPeriod } from "@/lib/billingPeriod";
import {
  type BillableOrders,
  availableBillableOrders,
  chosenInvoiceContract,
  fmtInvoiceMoney,
  generateInvoiceLines,
  invoiceTables,
  invoiceTotals,
  invoicingRoleFor,
  isFixedProgressOrder,
  itemPercentLimits,
  loadBillableOrders,
  loadInvoiceContracts,
  orderBillingMethod,
  orderBillingSummary,
  orderPercentLimits,
  saveOrderInvoice,
  startingContractId,
} from "@/lib/coInvoiceBuild";
import { splitWorkDone } from "@/lib/invoiceLineText";
import { orderViewer } from "@/lib/phone-order-list.server";
import type { EditableWoInvoice } from "@/lib/woInvoiceEdit";
import { EXTRAS_KEY } from "@/lib/woItemBilling";
import { CO_REASON_LABELS, type COReasonCode } from "@/types/changeOrder";

type Db = SupabaseClient<Database>;
type Builder = z.input<typeof InvoiceBuilder>;
type Selection = z.infer<typeof InvoiceSelectionInput>;

interface Setup {
  projectName: string;
  isTM: boolean;
  orgId: string;
  tables: ReturnType<typeof invoiceTables>;
  role: ReturnType<typeof invoicingRoleFor>;
  blocker: string | null;
  edit: EditableWoInvoice | undefined;
}

/** The draft being rebuilt, as the website's edit dialog receives it: the caller's own draft made from orders. */
async function editableDraft(db: Db, projectId: string, orgId: string, editId: string): Promise<EditableWoInvoice> {
  const [invoice, lines] = await Promise.all([
    db.from("invoices").select("id, invoice_number, status, project_id, contract_id, billing_period_start, billing_period_end").eq("id", editId).maybeSingle(),
    db
      .from("invoice_line_items")
      .select("source_co_id, source_entry_ids, current_billed, billed_percent, description, source_line_item_id, retainage_percent, sov_item_id, sort_order")
      .eq("invoice_id", editId)
      .order("sort_order"),
  ]);
  if (invoice.error) throw invoice.error;
  if (lines.error) throw lines.error;
  const row = invoice.data;
  if (!row || row.project_id !== projectId) throw apiError(404, "Invoice not found");
  const contract = row.contract_id ? await db.from("project_contracts").select("from_org_id").eq("id", row.contract_id).maybeSingle() : null;
  if (contract?.error) throw contract.error;
  if (contract?.data?.from_org_id !== orgId) throw apiError(404, "Invoice not found");
  if (row.status !== "DRAFT") throw apiError(409, "Only draft invoices can be edited.");
  if (lines.data.some((line) => !!line.sov_item_id) || !lines.data.some((line) => !!line.source_co_id)) {
    throw apiError(409, "This invoice is edited on the website.");
  }
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    contractId: row.contract_id,
    retainagePercent: Number(lines.data[0]?.retainage_percent ?? 0),
    periodStart: row.billing_period_start,
    periodEnd: row.billing_period_end,
    lines: lines.data.map((line) => ({
      source_co_id: line.source_co_id,
      source_entry_ids: line.source_entry_ids,
      current_billed: line.current_billed,
      billed_percent: line.billed_percent,
      description: line.description,
      source_line_item_id: line.source_line_item_id,
    })),
  };
}

async function setup(db: Db, userId: string, projectId: string, editId: string | undefined): Promise<Setup> {
  const [project, viewer] = await Promise.all([
    db.from("projects").select("id, name, contract_mode").eq("id", projectId).maybeSingle(),
    orderViewer(db, userId, projectId),
  ]);
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  const isTM = project.data.contract_mode === "tm";
  const role = invoicingRoleFor(viewer.orgType);
  const edit = editId ? await editableDraft(db, projectId, viewer.orgId, editId) : undefined;
  let blocker: string | null = null;
  if (!role) blocker = viewer.orgType === "GC" ? "A General Contractor receives invoices on a project; it doesn't make them from orders." : "Invoices for your company are made on the website.";
  // On a project billed from a Schedule of Values, new invoices start there; a draft made from orders can still be rebuilt.
  else if (!isTM && !edit) blocker = "On this project invoices start from the Schedule of Values. Create it on the website.";
  return { projectName: project.data.name, isTM, orgId: viewer.orgId, tables: invoiceTables(viewer.coV4), role, blocker, edit };
}

const contractLabel = (c: { from_org_name: string | null; to_org_name: string | null; to_role: string; contract_sum: number; created_at: string }) =>
  `${c.from_org_name ?? "—"} → ${c.to_org_name ?? c.to_role} · ${fmtInvoiceMoney(c.contract_sum)} · created ${new Date(c.created_at).toLocaleDateString("en-US")}`;

/** The selection step: every order the company may bill, how each is billed, and the agreements to bill on. */
export async function loadInvoiceBuilder(db: Db, userId: string, projectId: string, editId: string | undefined): Promise<Builder> {
  const s = await setup(db, userId, projectId, editId);
  const orderWord = s.isTM ? "work order" : "change order";
  const empty: Builder["start"] = { orderIds: [], selectedItems: [], itemPct: {}, itemNote: {}, percentById: {}, workNoteById: {}, mode: "per_co", retainagePercent: 0, contractId: "", periodStart: null, periodEnd: null };
  if (s.blocker) {
    return { projectId, projectName: s.projectName, orderWord, blocker: s.blocker, orders: [], contracts: [], contractNote: null, start: empty, edit: null };
  }
  const [state, contracts] = await Promise.all([
    loadBillableOrders(db, { projectId, orgId: s.orgId, role: s.role, tables: s.tables, editInvoice: s.edit }),
    loadInvoiceContracts(db, projectId, s.orgId, s.role),
  ]);
  const orders = availableBillableOrders(state).map((co) => {
    const summary = orderBillingSummary(state, co);
    const method = orderBillingMethod(state, co);
    const fixed = isFixedProgressOrder(state, co);
    return {
      id: co.id,
      title: co.title ?? co.co_number ?? (s.isTM ? "Untitled WO" : "Untitled CO"),
      number: co.co_number,
      reason: co.reason ? (CO_REASON_LABELS[co.reason as COReasonCode] ?? null) : null,
      location: co.location_tag ? (co.location_tag.split(" | ")[0] ?? null) : null,
      pricing: invoicePricingLabel(co.pricing_type),
      progress: co.completion_acknowledged_at ? "Work complete" : "Work in progress",
      balance: summary.limit > 0 ? `${fmtInvoiceMoney(summary.billed)} billed · ${fmtInvoiceMoney(summary.remaining)} remaining of ${fmtInvoiceMoney(summary.limit)}` : null,
      completedItems: state.completedCoIds.has(co.id),
      method,
      items: (state.billItems[co.id] ?? []).map((item) => ({ id: item.id, name: item.name, value: item.value, billed: item.billed, ...itemPercentLimits(item) })),
      extrasKey: fixed ? null : EXTRAS_KEY(co.id),
      percent: method === "percent" ? orderPercentLimits(state, co) : null,
    };
  });
  return {
    projectId,
    projectName: s.projectName,
    orderWord,
    blocker: null,
    orders,
    contracts: contracts.map((c) => ({ id: c.id, label: contractLabel(c) })),
    contractNote:
      contracts.length > 1
        ? `This project has ${contracts.length} contracts between your organization and the same upstream party. Pick the contract this invoice belongs to — billing the wrong one will corrupt contract totals.`
        : contracts.length === 0
          ? "No upstream contract found for your organization on this project. An invoice can't be created until a contract exists."
          : null,
    start: {
      ...state.start,
      contractId: startingContractId(contracts, s.edit?.contractId),
      periodStart: s.edit?.periodStart ?? null,
      periodEnd: s.edit?.periodEnd ?? null,
    },
    edit: s.edit ? { id: s.edit.id, number: s.edit.invoiceNumber } : null,
  };
}

async function build(db: Db, userId: string, input: Selection): Promise<{ s: Setup; state: BillableOrders; generated: Awaited<ReturnType<typeof generateInvoiceLines>>; orderIds: string[] }> {
  const s = await setup(db, userId, input.id, input.edit);
  if (s.blocker) throw apiError(409, s.blocker);
  const state = await loadBillableOrders(db, { projectId: input.id, orgId: s.orgId, role: s.role, tables: s.tables, editInvoice: s.edit });
  // Only orders this company may bill right now; anything else was ticked on a stale screen.
  const allowed = new Set(availableBillableOrders(state).map((co) => co.id));
  const orderIds = [...new Set(input.orderIds)];
  if (orderIds.length === 0) throw apiError(400, `Choose at least one ${s.isTM ? "work order" : "change order"} to bill.`);
  if (orderIds.some((id) => !allowed.has(id))) throw apiError(409, "The billable orders changed. Go back and choose them again.");
  let generated;
  try {
    generated = await generateInvoiceLines(db, {
      state,
      orgId: s.orgId,
      tables: s.tables,
      selection: { orderIds, selectedItems: input.selectedItems, itemPct: input.itemPct, itemNote: input.itemNote, percentById: input.percentById, workNoteById: input.workNoteById, mode: input.mode },
    });
  } catch (error) {
    // The overbilling guard speaks in the website's own words.
    if (error instanceof Error && /would bill \$/.test(error.message)) throw apiError(409, error.message);
    throw error;
  }
  return { s, state, generated, orderIds };
}

/** The lines an invoice would carry, for the review step. */
export async function previewInvoice(db: Db, userId: string, input: Selection): Promise<z.input<typeof InvoicePreview>> {
  const { generated } = await build(db, userId, input);
  return {
    lines: generated.lines.map((line) => {
      const text = splitWorkDone(line.description);
      return { description: text.main, workDone: text.note, type: line.type, amount: line.amount };
    }),
    subtotal: invoiceTotals(generated.lines, 0).subtotal,
  };
}

/** Saves the draft: the lines are worked out again here, never taken from the phone. */
export async function saveInvoice(db: Db, userId: string, input: z.infer<typeof SaveInvoiceInput>): Promise<{ id: string; number: string; message: string }> {
  const periodProblem = validateBillingPeriod(parseBillingDay(input.periodStart), parseBillingDay(input.periodEnd), true);
  if (periodProblem) throw apiError(400, periodProblem);
  const { s, state, generated, orderIds } = await build(db, userId, input);
  if (generated.lines.length === 0) throw apiError(409, "No billable items found in selected change orders.");
  const contracts = await loadInvoiceContracts(db, input.id, s.orgId, s.role);
  const { contract, problem } = chosenInvoiceContract(contracts, input.contractId);
  if (!contract) throw apiError(409, problem ?? "No upstream contract found for this project.");
  const saved = await saveOrderInvoice(db, {
    projectId: input.id,
    userId,
    isTM: s.isTM,
    state,
    generated,
    orderIds,
    contract,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    retainagePercent: input.retainagePercent,
    editInvoice: s.edit,
  });
  return { ...saved, message: s.edit ? `Invoice ${saved.number} updated` : s.isTM ? "Invoice created from work orders" : "Invoice created from change orders" };
}
