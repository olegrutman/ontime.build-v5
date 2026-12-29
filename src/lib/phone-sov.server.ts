import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import {
  type ProjectSchedule,
  type SaveBulkInvoicesInput,
  type SaveScheduleInvoiceInput,
  type ScheduleInvoiceBuilder,
  type ScheduleInvoiceStart,
  SOV_MARK_TONE,
} from "./api-schemas/sov";
import { parseBillingDay, validateBillingPeriod } from "./billingPeriod";
import { baseContractSum } from "./contractSums";
import { buildInvoiceNumberWith, invoiceOrderReference } from "./invoiceNumber";
import { type OrderViewer, orderViewer } from "./phone-order-list.server";
import { loadCoSchedules, loadContractSovs, visibleCoSchedules } from "./sovData";
import {
  type SovBillingData,
  type SovBillingItem,
  type SovRevisionLine,
  billedSovItems,
  bulkInvoiceGroups,
  coInvoiceLabel,
  coLumpFigures,
  contractForBilling,
  createBulkCoInvoice,
  createSovInvoice,
  extractScopeOfWork,
  loadSovBilling,
  reviseSovInvoice,
  sovBillingItems,
  sovEquipmentBill,
  sovForBilling,
  sovItemOverbilled,
  sovPercentBill,
  splitBulkInvoiceOrders,
  upstreamSovContracts,
} from "./sovInvoiceBuild";
import { contractDisplayName, contractsMissingSovs, coScheduleFigures, isWorkOrderContract, sovBilledSummary, sovItemBilledLabel, sovItemProgress, sovMarks, sovMoney, sovNotice, sovReadiness, sovSections, sovTotals } from "./sovView";

type Db = SupabaseClient<Database>;
type Start = z.input<typeof ScheduleInvoiceStart>;
type Builder = z.input<typeof ScheduleInvoiceBuilder>;

const currency = (amount: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount);
const cents = (amount: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount || 0);

async function projectRow(db: Db, projectId: string) {
  const project = await db.from("projects").select("id, name, status, contract_mode").eq("id", projectId).maybeSingle();
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  return project.data;
}

/**
 * Whether the company can start an invoice against the schedule here: the website's New Invoice button and the
 * reasons it is greyed out. Null where the website shows no button (a remodel / T&M project bills its work orders).
 */
export async function scheduleInvoiceStart(db: Db, viewer: OrderViewer, project: { id: string; status: string | null; contract_mode: string | null }): Promise<Start | null> {
  if (project.contract_mode === "tm" || viewer.orgType === "GC") return null;
  const [contracts, sovs] = await Promise.all([
    db.from("project_contracts").select("id, contract_sum, trade, to_org_id, from_org_id").eq("project_id", project.id),
    db.from("project_sov").select("id, contract_id, is_locked").eq("project_id", project.id).eq("sov_kind", "base"),
  ]);
  if (contracts.error) throw contracts.error;
  if (sovs.error) throw sovs.error;
  if (!contracts.data.some((contract) => contract.from_org_id === viewer.orgId)) return null;
  const notActive = !!project.status && project.status !== "active" && viewer.orgType !== "SUPPLIER";
  const readiness = sovReadiness(contracts.data, sovs.data, viewer.orgId);
  return {
    label: "New invoice",
    blocker: notActive ? "Project setup incomplete. Waiting for required parties." : readiness.isReady ? null : readiness.message,
  };
}

/** The project's schedules under the website's headings, each with its lines and what is billed, and the change-order schedules. */
export async function loadProjectSchedule(db: Db, userId: string, projectId: string, site: string): Promise<z.input<typeof ProjectSchedule>> {
  const [project, viewer] = await Promise.all([projectRow(db, projectId), orderViewer(db, userId, projectId)]);
  const isFC = viewer.orgType === "FC";
  const [data, schedules, newInvoice] = await Promise.all([
    loadContractSovs(db, projectId, { orgId: viewer.orgId, userId }),
    loadCoSchedules(db, projectId),
    scheduleInvoiceStart(db, viewer, project),
  ]);
  const { contracts, sovs } = data;
  const base = { project: { id: projectId, name: project.name }, sections: [], missing: [], orderSchedules: [], ordersTotal: 0, ordersBilled: 0, newInvoice, url: `${site}/project/${projectId}/sov` };
  if (contracts.length === 0) {
    return { ...base, empty: { title: "No Contracts Found", detail: "Add contracts in the Project Setup to create a Schedule of Values. Each contract will have its own SOV tied to the contract amount." } };
  }
  if (sovs.length === 0) {
    return {
      ...base,
      empty: isFC
        ? { title: "No Schedule of Values", detail: "The Subcontractor has not created a Schedule of Values for this project yet." }
        : { title: "Create Schedule of Values", detail: `Create SOVs for your ${contracts.length} contract${contracts.length > 1 ? "s" : ""}. Each contract will get matching line items with percentage allocations. This is done on the website.` },
    };
  }
  const card = (sov: (typeof sovs)[number]) => {
    const contract = contracts.find((entry) => entry.id === sov.contract_id);
    const items = data.items[sov.id] ?? [];
    const totals = sovTotals(items);
    const state = { isLocked: sov.is_locked, hasBilling: data.billing[sov.id] ?? false, itemCount: items.length, totals };
    return {
      id: sov.id,
      name: contract ? contractDisplayName(contract.from_role, contract.to_role, contract.from_org_name, contract.to_org_name) : sov.sov_name || "Unnamed SOV",
      kind: isWorkOrderContract(contract) ? "Work Order" : "Contract",
      summary: `${sovMoney(contract ? baseContractSum(contract) : 0)} • ${items.length} item${items.length !== 1 ? "s" : ""}`,
      extra: contract?.co_approved_sum && contract.co_approved_sum > 0 ? `+ ${sovMoney(contract.co_approved_sum)} in approved COs (billed separately)` : null,
      billedSummary: sovBilledSummary(totals),
      billedPct: totals.totalValue > 0 ? Math.min(100, (totals.totalBilled / totals.totalValue) * 100) : 0,
      marks: sovMarks(state).map((mark) => ({ label: mark.label, tone: SOV_MARK_TONE[mark.kind] })),
      notice: sovNotice(state),
      lines: items.map((item) => {
        const progress = sovItemProgress(item);
        const billed = sovItemBilledLabel(item);
        return {
          id: item.id,
          name: item.item_name,
          tag: item.line_category === "equipment" ? "Equipment" : item.source === "user" ? "Custom" : null,
          pct: item.percent_of_contract || 0,
          value: item.value_amount || 0,
          billedLabel: billed.label,
          overbilled: billed.overbilled,
          billedPct: Math.min(100, progress.pct),
          remaining: progress.remaining,
        };
      }),
      total: items.length > 0 ? `Total: ${totals.totalPercent.toFixed(2)}% = ${sovMoney(totals.totalValue)}` : null,
      billed: items.length > 0 && totals.totalBilled > 0 ? `Billed: ${sovMoney(totals.totalBilled)}` : null,
    };
  };
  const visible = visibleCoSchedules(schedules, contracts.map((contract) => contract.id));
  const grand = coScheduleFigures(visible.flatMap((schedule) => schedule.items));
  return {
    ...base,
    empty: null,
    sections: sovSections(sovs, contracts, { isTC: viewer.orgType === "TC", orgId: viewer.orgId }).map((section) => ({ title: section.title, schedules: section.sovs.map(card) })),
    // A Crew doesn't set schedules up, so it is never told one is missing.
    missing: isFC
      ? []
      : contractsMissingSovs(contracts, sovs, viewer.orgId, data.isProjectCreator).map((contract) => ({
          id: contract.id,
          label: `${contractDisplayName(contract.from_role, contract.to_role, contract.from_org_name, contract.to_org_name)} · ${sovMoney(baseContractSum(contract))}`,
        })),
    orderSchedules: visible.map((schedule) => ({
      id: schedule.id,
      name: schedule.sov_name || schedule.co_number || "Change order",
      orderId: schedule.source_co_id,
      ...coScheduleFigures(schedule.items),
      lines: schedule.items.map((item) => ({
        id: item.id,
        name: item.item_name,
        pct: item.percent_of_contract,
        value: item.value_amount,
        billed: item.total_billed_amount,
        remaining: Math.max(0, item.value_amount - item.total_billed_amount),
      })),
    })),
    ordersTotal: grand.total,
    ordersBilled: grand.billed,
  };
}

/* ── Billing ── */

interface Revision {
  id: string;
  number: string;
  contractId: string;
  /** The schedule the invoice was billed on: the agreement's base schedule or a change order's own. */
  sovId: string | null;
  revisionCount: number;
  periodStart: string | null;
  periodEnd: string | null;
  notes: string | null;
  lines: SovRevisionLine[];
}

/** The company's own Schedule of Values invoice, as a draft or returned, ready to be rewritten and sent again. */
async function revisionOf(db: Db, userId: string, projectId: string, orgId: string, invoiceId: string): Promise<Revision> {
  const [invoice, lines] = await Promise.all([
    db.from("invoices").select("id, invoice_number, status, project_id, contract_id, sov_id, billing_period_start, billing_period_end, notes, revision_count, created_by").eq("id", invoiceId).maybeSingle(),
    db.from("invoice_line_items").select("sov_item_id, billed_percent, current_billed").eq("invoice_id", invoiceId).order("sort_order"),
  ]);
  if (invoice.error) throw invoice.error;
  if (lines.error) throw lines.error;
  const row = invoice.data;
  if (!row || row.project_id !== projectId || !row.contract_id) throw apiError(404, "Invoice not found");
  const contract = await db.from("project_contracts").select("from_org_id").eq("id", row.contract_id).maybeSingle();
  if (contract.error) throw contract.error;
  const isIssuer = contract.data?.from_org_id === orgId;
  if (!isIssuer && row.created_by !== userId) throw apiError(404, "Invoice not found");
  if (!(row.status === "DRAFT" && isIssuer) && row.status !== "REJECTED") throw apiError(409, "Only a draft or returned invoice can be revised.");
  const sovLines = lines.data.filter((line) => !!line.sov_item_id);
  if (sovLines.length === 0) throw apiError(409, "This invoice wasn't made from a Schedule of Values.");
  return {
    id: row.id,
    number: row.invoice_number,
    contractId: row.contract_id,
    sovId: row.sov_id,
    revisionCount: row.revision_count || 0,
    periodStart: row.billing_period_start,
    periodEnd: row.billing_period_end,
    notes: row.notes,
    lines: sovLines.map((line) => ({ sov_item_id: line.sov_item_id as string, billed_percent: Number(line.billed_percent || 0), current_billed: Number(line.current_billed || 0) })),
  };
}

interface Setup {
  projectName: string;
  viewer: OrderViewer;
  blocker: string | null;
  revision: Revision | null;
  data: SovBillingData;
}

async function setup(db: Db, userId: string, projectId: string, editId: string | undefined): Promise<Setup> {
  const [project, viewer] = await Promise.all([projectRow(db, projectId), orderViewer(db, userId, projectId)]);
  const revision = editId ? await revisionOf(db, userId, projectId, viewer.orgId, editId) : null;
  const start = await scheduleInvoiceStart(db, viewer, project);
  let blocker: string | null = null;
  if (project.contract_mode === "tm") blocker = "On this project invoices are made from its work orders.";
  else if (viewer.orgType === "GC") blocker = "A General Contractor receives invoices on a project; it doesn't make them.";
  else if (!start) blocker = "No contracts available for invoicing. You can only create invoices for contracts where your organization is the contractor (Subcontractor or Crew). Please accept a contract first.";
  // A returned invoice can be corrected even while a new one could not be started.
  else if (start.blocker && !revision) blocker = start.blocker;
  const data = blocker ? { contracts: [], sovs: [], items: [], cos: [], coError: null } : await loadSovBilling(db, projectId, viewer.orgId);
  return { projectName: project.name, viewer, blocker, revision, data };
}

const contractName = (contract: { from_role: string; to_role: string; from_org_name?: string | undefined; to_org_name?: string | undefined }) =>
  `${contract.from_org_name || contract.from_role} → ${contract.to_org_name || contract.to_role}`;

function billLine(item: SovBillingItem, revision: SovRevisionLine | null) {
  // A revision's own billing was already taken back off the line when the invoice was returned.
  return {
    id: item.id,
    name: item.item_name,
    equipment: item.line_category === "equipment",
    value: item.value_amount,
    previousPct: item.total_completion_percent || 0,
    previousAmount: item.total_billed_amount || 0,
    remainingAmount: Math.max(0, item.value_amount - (item.total_billed_amount || 0)),
    // Two decimals, rounded down, so a float's tail never shows or asks for more than is left.
    maxPct: Math.floor(item.maxAllowedPercent * 100 + 1e-6) / 100,
    startPct: revision ? item.thisBillPercent : 0,
    startAmount: revision ? item.thisBillAmount : 0,
  };
}

/** The schedule a revision is rewritten on: the invoice's own, which must hold every line it bills; never a fallback to another schedule. */
function revisionSchedule(data: SovBillingData, revision: Revision) {
  const lineIds = new Set(revision.lines.map((line) => line.sov_item_id));
  const sov = data.sovs.find((entry) => entry.id === revision.sovId) ?? data.sovs.find((entry) => data.items.some((item) => item.sov_id === entry.id && lineIds.has(item.id)));
  if (!sov || [...lineIds].some((id) => !data.items.some((item) => item.id === id && item.sov_id === sov.id))) {
    throw apiError(409, "This invoice's schedule changed, so it can't be revised here. Revise it on the website.");
  }
  const orderId = sov.sov_kind === "change_order" ? (sov.source_co_id ?? null) : null;
  return { sov, orderId, key: orderId ? `order:${orderId}` : `contract:${revision.contractId}` };
}

/** What can be billed on a fixed-price project: each agreement's schedule, each approved change order, and several orders at once. */
export async function loadScheduleBuilder(db: Db, userId: string, projectId: string, editId: string | undefined): Promise<Builder> {
  const s = await setup(db, userId, projectId, editId);
  const base = { projectId, projectName: s.projectName, note: null, targets: [], bulk: null, edit: null };
  if (s.blocker) return { ...base, blocker: s.blocker };
  const { data, revision } = s;
  const upstream = upstreamSovContracts(data.contracts, s.viewer.orgId, s.viewer.orgType);
  const shown = revision ? upstream.filter((contract) => contract.id === revision.contractId) : upstream;
  const shownAll = revision ? data.contracts.filter((contract) => contract.id === revision.contractId && contract.from_org_id === s.viewer.orgId) : [];
  if (revision && shown.length === 0 && shownAll.length === 0) throw apiError(409, "This invoice's contract is no longer one your company bills on.");
  if (!revision && upstream.length === 0 && data.cos.length === 0) {
    return { ...base, blocker: "No contracts available for invoicing. You can only create invoices for contracts where your organization is the contractor (Subcontractor or Crew). Please accept a contract first." };
  }
  if (!revision && data.sovs.length === 0 && data.cos.length === 0) return { ...base, blocker: "No SOV or approved Change Orders found. Create an SOV or get a CO approved first." };

  const revised = revision ? revisionSchedule(data, revision) : null;
  const targets: Builder["targets"] = (revision && shown.length === 0 ? shownAll : shown).map((contract) => {
    const sov = revised ? revised.sov : sovForBilling(data.sovs, contract.id, null);
    const items = sovBillingItems(data.items, sov, revision?.lines);
    const workOrder = contract.trade === "Work Order" || contract.trade === "Work Order Labor";
    return {
      key: revised ? revised.key : `contract:${contract.id}`,
      group: revised?.orderId ? "Approved Change Orders" : "Base Contracts",
      label: `${workOrder ? "[Work Order]" : "[Contract]"} ${contractName(contract)} — ${currency(contract.contract_sum || 0)}`,
      disabled: false,
      method: "lines" as const,
      retainagePct: contract.retainage_percent || 0,
      problem: !sov || items.length === 0
        ? "No SOV items found for this contract. Create an SOV first."
        : !sov.is_locked && !revised?.orderId
          ? "The SOV for this contract is not locked yet. Lock the SOV before creating invoices to prevent billing against draft values."
          : null,
      lines: items.map((item) => billLine(item, revision?.lines.find((line) => line.sov_item_id === item.id) ?? null)),
      order: null,
    };
  });
  if (!revision) {
    for (const co of data.cos) {
      const contract = contractForBilling(upstream, data.contracts, co.contract_id, true);
      const sov = sovForBilling(data.sovs, co.contract_id, co);
      const figures = coLumpFigures(co, 0);
      const fullyBilled = co.remaining <= 0.005;
      targets.push({
        key: `order:${co.co_id}`,
        group: "Approved Change Orders",
        label: `${invoiceOrderReference(co.co_number)} · ${co.title || "Change Order"}${co.to_org_name ? ` → ${co.to_org_name}` : ""} — ${currency(co.grand_total)}${fullyBilled ? " (fully billed)" : co.already_billed > 0 ? ` (remaining ${currency(co.remaining)})` : ""}`,
        disabled: fullyBilled || !contract,
        method: sov ? "lines" : "amount",
        retainagePct: contract?.retainage_percent || 0,
        problem: null,
        lines: sovBillingItems(data.items, sov).map((item) => billLine(item, null)),
        order: {
          title: co.title || "Change Order",
          scope: extractScopeOfWork(co.description),
          ref: invoiceOrderReference(co.co_number),
          under: `${co.from_org_name || "Your company"} → ${co.to_org_name || co.to_role || "upstream party"}${co.contract_sum > 0 ? ` · Contract ${currency(co.contract_sum)}` : ""}`,
          total: co.grand_total,
          billed: co.already_billed,
          remaining: co.remaining,
          previousPct: figures.previousPct,
          maxPct: figures.maxPct,
        },
      });
    }
  }

  const { billable, partiallyBilled } = splitBulkInvoiceOrders(data.cos);
  const openOrders = data.cos.filter((co) => co.remaining > 0.005).length;
  return {
    ...base,
    blocker: null,
    note: data.coError ? `Some billing data could not be loaded: ${data.coError}` : null,
    targets,
    bulk: !revision && openOrders >= 1
      ? {
          orders: billable.map((co) => ({
            id: co.co_id,
            label: `${invoiceOrderReference(co.co_number)} · ${co.title || "Change Order"}`,
            detail: `${co.to_org_name ? `Bill to ${co.to_org_name}` : "Upstream party"}${co.already_billed > 0 ? ` · ${cents(co.already_billed)} already billed` : ""}`,
            remaining: co.remaining,
            contractId: co.contract_id,
          })),
          partialNote: partiallyBilled.length === 0
            ? null
            : `${partiallyBilled.length === 1 ? "1 partially billed order is not included in this bulk invoice." : `${partiallyBilled.length} partially billed orders are not included in this bulk invoice.`} Use New invoice for progress billing: ${partiallyBilled.map((co) => invoiceOrderReference(co.co_number)).join(", ")}.`,
        }
      : null,
    edit: revision ? { id: revision.id, number: revision.number, targetKey: revised?.key ?? `contract:${revision.contractId}`, periodStart: revision.periodStart, periodEnd: revision.periodEnd, notes: revision.notes } : null,
  };
}

function periodProblem(start: string, end: string): string | null {
  return validateBillingPeriod(parseBillingDay(start), parseBillingDay(end), true);
}

/** Saves a draft billed against a schedule or one change order, or rewrites and resends the invoice named in edit. The amounts are worked out here. */
export async function saveScheduleInvoice(db: Db, userId: string, input: z.infer<typeof SaveScheduleInvoiceInput>): Promise<{ id: string; number: string; message: string }> {
  const problem = periodProblem(input.periodStart, input.periodEnd);
  if (problem) throw apiError(400, problem);
  const s = await setup(db, userId, input.id, input.edit);
  if (s.blocker) throw apiError(409, s.blocker);
  const { data, revision } = s;
  const upstream = upstreamSovContracts(data.contracts, s.viewer.orgId, s.viewer.orgType);
  const [kind, targetId = ""] = input.target.split(":");
  const co = kind === "order" ? (data.cos.find((entry) => entry.co_id === targetId) ?? null) : null;
  const revised = revision ? revisionSchedule(data, revision) : null;
  if (revised && input.target !== revised.key) throw apiError(409, "Contract is locked for revision.");
  if (kind !== "contract" && !co && !revised) throw apiError(409, "What can be billed changed. Go back and choose again.");
  const contractId = revision ? revision.contractId : co ? co.contract_id : targetId;
  const contract = revised
    ? data.contracts.find((entry) => entry.id === contractId && entry.from_org_id === s.viewer.orgId)
    : contractForBilling(upstream, data.contracts, contractId, !!co);
  if (!contract) throw apiError(409, "What can be billed changed. Go back and choose again.");
  const sov = revised ? revised.sov : sovForBilling(data.sovs, contractId, co);
  const notes = input.notes?.trim() || null;

  // A change order without its own schedule on this agreement: one amount.
  if (co && !sov && !revised) {
    const amount = Math.round((input.amount ?? 0) * 100) / 100;
    if (amount <= 0) throw apiError(400, "Enter an amount to bill for this Change Order");
    if (coLumpFigures(co, amount).overbilling) throw apiError(409, "Bill amount exceeds the CO's remaining balance");
    const number = await buildInvoiceNumberWith(db, { projectId: input.id, projectName: s.projectName, fromOrgName: contract.from_org_name, toOrgName: contract.to_org_name, coNumber: co.co_number });
    const saved = await createSovInvoice(db, { projectId: input.id, userId, contract, sov: null, co, coBillAmount: amount, items: [], invoiceNumber: number, periodStart: input.periodStart, periodEnd: input.periodEnd, notes });
    return { ...saved, message: "Invoice created successfully" };
  }

  if (!sov) throw apiError(409, "No SOV items found for this contract. Create an SOV first.");
  if (!co && !revised?.orderId && !sov.is_locked) throw apiError(409, "SOV must be locked before creating invoices");
  const typed = new Map(input.lines.map((line) => [line.id, line]));
  const items = sovBillingItems(data.items, sov, revision?.lines);
  if ([...typed.keys()].some((id) => !items.some((item) => item.id === id))) throw apiError(409, "The schedule changed. Go back and choose the lines again.");
  const billing = items.map((item) => {
    const line = typed.get(item.id);
    if (!line) return { ...item, enabled: false, thisBillPercent: 0, thisBillAmount: 0 };
    const asked = item.line_category === "equipment" ? (line.amount ?? 0) : (line.pct ?? 0);
    const held = item.line_category === "equipment" ? sovEquipmentBill(item, asked) : sovPercentBill(item, asked);
    // A figure above what the line has left is refused, never quietly lowered.
    const over = item.line_category === "equipment" ? asked > held.thisBillAmount + 0.005 : asked > held.thisBillPercent + 0.000001;
    if (over) throw apiError(409, `"${item.item_name}" has less left to bill than that. Refresh and try again.`);
    return { ...item, enabled: true, ...held };
  });
  if (billedSovItems(billing).length === 0) throw apiError(400, "Please select at least one SOV item to bill");
  if (billing.some(sovItemOverbilled)) throw apiError(409, "Please fix overbilling errors before submitting");

  if (revision) {
    await reviseSovInvoice(db, {
      invoiceId: revision.id,
      invoiceNumber: revision.number,
      revisionCount: revision.revisionCount,
      projectId: input.id,
      userId,
      retainagePercent: contract.retainage_percent || 0,
      items: billing,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      notes,
    });
    return { id: revision.id, number: revision.number, message: "Invoice revised and resubmitted" };
  }
  const number = await buildInvoiceNumberWith(db, { projectId: input.id, projectName: s.projectName, fromOrgName: contract.from_org_name, toOrgName: contract.to_org_name, coNumber: co?.co_number ?? null });
  const saved = await createSovInvoice(db, { projectId: input.id, userId, contract, sov, co, coBillAmount: 0, items: billing, invoiceNumber: number, periodStart: input.periodStart, periodEnd: input.periodEnd, notes });
  return { ...saved, message: "Invoice created successfully" };
}

/** Bills several approved change orders in full: one itemized draft per agreement, or one per order. */
export async function saveBulkInvoices(db: Db, userId: string, input: z.infer<typeof SaveBulkInvoicesInput>): Promise<{ count: number; firstId: string; message: string }> {
  const problem = periodProblem(input.periodStart, input.periodEnd);
  if (problem) throw apiError(400, problem);
  const s = await setup(db, userId, input.id, undefined);
  if (s.blocker) throw apiError(409, s.blocker);
  const { billable } = splitBulkInvoiceOrders(s.data.cos);
  const wanted = [...new Set(input.orderIds)];
  const picked = billable.filter((co) => wanted.includes(co.co_id));
  if (picked.length !== wanted.length) throw apiError(409, "The change orders that can be billed changed. Go back and choose them again.");
  const groups = bulkInvoiceGroups(picked, input.combine);
  const made: { id: string }[] = [];
  for (const group of groups) {
    try {
      made.push(await createBulkCoInvoice(db, { projectId: input.id, userId, contractId: group.contractId, orders: group.orders, contracts: s.data.contracts, periodStart: input.periodStart, periodEnd: input.periodEnd, notes: input.notes?.trim() || null }));
    } catch (error) {
      // The itemizing guard speaks in the website's own words.
      if (error instanceof Error && /Itemized work totals|progress billing|could not be resolved/.test(error.message)) {
        throw apiError(409, made.length > 0 ? `${made.length} of ${groups.length} invoices were created, then: ${error.message}` : error.message);
      }
      throw error;
    }
  }
  return { count: made.length, firstId: made[0]!.id, message: made.length === 1 ? "Invoice created" : `${made.length} invoices created` };
}
