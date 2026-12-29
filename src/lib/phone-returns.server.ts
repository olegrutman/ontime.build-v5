import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { formatPhone } from "@/lib/formatPhone";
import { VIRTUAL_CATEGORIES } from "@/types/poWizardV2";
import {
  CONDITIONS_REQUIRING_NOTES,
  RETURN_CONDITIONS,
  RETURN_REASON_DETAILS,
  RETURN_REASONS,
  URGENCY_OPTIONS,
  WRONG_TYPE_LABELS,
  WRONG_TYPES,
  type PickupType,
  type RestockingType,
  type Return,
  type ReturnCondition,
  type ReturnItem,
  type ReturnReason,
  type ReturnStatus,
  type WrongType,
} from "@/types/return";

import { apiError } from "./api-route";
import {
  restockingProblem,
  reviewProblem,
  type CreateReturnInput,
  type PriceReturnInput,
  type ProjectReturns,
  type ReturnActionInput,
  type ReturnBuilder,
  type ReturnDetail,
  type ReviewReturnInput,
} from "./api-schemas/returns";
import { purchaseOrderViewer } from "./phone-purchase-orders.server";
import { poPricingVisibility } from "./poView";
import { loadPurchaseOrderRouting } from "./purchaseOrdersData";
import {
  approveReturnReview,
  changeReturnStatus,
  createReturn,
  deleteReturn,
  loadDeliveredItems,
  loadReturn,
  loadReturns,
  loadReturnSuppliers,
  priceReturn,
  rejectReturn,
  scheduleReturn,
} from "./returnsData";
import {
  PICKUP_TYPES,
  pricedQty,
  pricingItems,
  RETURN_FILTERS,
  RETURN_STATUS_MARK,
  restockingLabel,
  returnActions,
  returnCardCredit,
  returnCreditPending,
  returnHeaderLine,
  returnItemComplete,
  returnMoney,
  returnSourceCreditVisible,
  returnSourceUnitPrice,
  returnQtyParts,
  returnReasonLine,
  returnStatusLabel,
  reviewDecisionStart,
  type ReturnMark,
  type ReviewDecision,
} from "./returnView";

type Db = SupabaseClient<Database>;
type Row = z.input<typeof ProjectReturns>["returns"][number];
type Detail = z.input<typeof ReturnDetail>;

const TONE: Record<ReturnMark, Row["tone"]> = { neutral: "neutral", info: "neutral", watch: "amber", healthy: "green", at_risk: "red" };
const CREATOR_ROLES = ["GeneralContractor", "Subcontractor", "General Contractor", "Trade Contractor"];

const CATEGORY_LABEL: Record<string, string> = {};
for (const category of Object.values(VIRTUAL_CATEGORIES)) CATEGORY_LABEL[category.dbCategory] = category.displayName;

async function projectName(db: Db, projectId: string): Promise<string> {
  const project = await db.from("projects").select("id, name").eq("id", projectId).maybeSingle();
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  return project.data.name;
}

/** The company a person sees returns as (their first, as on the website) and whether this project's material prices are another company's. */
async function viewer(db: Db, userId: string, projectId: string) {
  const me = await purchaseOrderViewer(db, userId);
  const routing = me.isTC ? await loadPurchaseOrderRouting(db, { projectId, orgId: me.orgId, isTC: true }) : null;
  return { ...me, hidePricing: me.isTC && routing?.materialResponsibility === "GC" };
}

/** A General Contractor or Subcontractor that has joined the project may start a return; nobody else. */
async function mayCreate(db: Db, projectId: string, me: { orgId: string; isSupplier: boolean }): Promise<boolean> {
  if (me.isSupplier) return false;
  const team = await db.from("project_team").select("id").eq("project_id", projectId).eq("org_id", me.orgId).eq("status", "Accepted").in("role", CREATOR_ROLES).limit(1);
  if (team.error) throw team.error;
  return team.data.length > 0;
}

/** Resolve source-order price access once for the list or detail, failing closed for missing orders. */
async function visibleSourceOrders(db: Db, returns: Return[], orgId: string): Promise<Set<string>> {
  const ids = [...new Set(returns.flatMap((ret) => (ret.return_items ?? []).map((item) => item.po_id)))];
  const visible = new Set<string>();
  for (let offset = 0; offset < ids.length; offset += 100) {
    const result = await db.from("purchase_orders").select("id, status, created_by_org_id, pricing_owner_org_id").in("id", ids.slice(offset, offset + 100));
    if (result.error) throw result.error;
    for (const po of result.data) if (poPricingVisibility(po, orgId).canViewPricing) visible.add(po.id);
  }
  return visible;
}

function row(ret: Return, canView: boolean): Row {
  const credit = returnCardCredit(ret, canView);
  return {
    id: ret.id,
    number: ret.return_number,
    status: ret.status,
    statusLabel: returnStatusLabel(ret.status),
    tone: TONE[RETURN_STATUS_MARK[ret.status as ReturnStatus] ?? "neutral"],
    reasonLine: returnReasonLine(ret),
    itemCount: ret.return_items?.length ?? 0,
    pickupDate: ret.pickup_date ?? null,
    urgency: ret.urgency && ret.urgency !== "Standard" ? ret.urgency : null,
    credit: credit ? `${credit.label}: $${credit.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}` : null,
  };
}

/** A project's returns, newest first, as the website's list shows them to this company. */
export async function loadProjectReturns(db: Db, userId: string, projectId: string, site: string): Promise<z.input<typeof ProjectReturns>> {
  const name = await projectName(db, projectId);
  const me = await viewer(db, userId, projectId);
  const [returns, canCreate] = await Promise.all([loadReturns(db, projectId), mayCreate(db, projectId, me)]);
  const visibleOrders = me.isSupplier ? new Set<string>() : await visibleSourceOrders(db, returns, me.orgId);
  return {
    project: { id: projectId, name },
    returns: returns.map((ret) => row(ret, returnSourceCreditVisible(ret, me, visibleOrders))),
    filters: RETURN_FILTERS.map((filter) => ({
      key: filter.value,
      label: filter.label,
      count: filter.value === "all" ? returns.length : returns.filter((ret) => ret.status === filter.value).length,
    })).filter((filter) => filter.key === "all" || filter.count > 0),
    canCreate,
    url: `${site}/project/${projectId}/returns`,
  };
}

interface Loaded {
  ret: Return;
  items: ReturnItem[];
  detail: Detail;
}

/** One return as this company sees it on the website, with what it may do next. */
export async function loadReturnDetail(db: Db, userId: string, id: string, site: string): Promise<Loaded> {
  const ret = await loadReturn(db, id);
  if (!ret) throw apiError(404, "Return not found");
  const [name, me] = await Promise.all([projectName(db, ret.project_id), viewer(db, userId, ret.project_id)]);
  const items = (ret.return_items ?? []) as ReturnItem[];
  const visibleOrders = me.isSupplier ? new Set<string>() : await visibleSourceOrders(db, [ret], me.orgId);
  const canView = returnSourceCreditVisible(ret, me, visibleOrders);
  const can = returnActions(ret, me.orgId);
  const money = (value: number | null | undefined) => (canView && Number(value) ? returnMoney(Number(value)) : null);
  const logistics = [
    ...(ret.pickup_type ? [{ label: "Pickup", value: ret.pickup_type }] : []),
    ...(ret.pickup_date ? [{ label: "Date", value: ret.pickup_date }] : []),
    ...(ret.contact_name ? [{ label: "Contact", value: `${ret.contact_name}${ret.contact_phone ? ` • ${ret.contact_phone}` : ""}` }] : []),
    ...(ret.instructions ? [{ label: "Instructions", value: ret.instructions }] : []),
  ];
  const detail: Detail = {
    ...row(ret, canView),
    projectId: ret.project_id,
    projectName: name,
    headerLine: returnHeaderLine(ret),
    supplierName: ret.supplier_org?.name ?? null,
    createdByName: ret.created_by_org?.name ?? null,
    logistics: ret.pickup_type || ret.contact_name ? logistics : [],
    items: items.map((item) => {
      const qty = returnQtyParts(item);
      return {
        id: item.id,
        description: item.description_snapshot,
        reason: item.reason ?? null,
        qty: Number(qty.shown),
        qtyOf: qty.of == null ? null : Number(qty.of),
        uom: item.uom,
        condition: item.condition,
        conditionNotes: item.condition_notes ?? null,
        returnable: item.returnable_flag,
        returnableTone: item.returnable_flag === "Yes" ? ("green" as const) : item.returnable_flag === "No" ? ("red" as const) : ("neutral" as const),
        nonreturnableReason: item.nonreturnable_reason ?? null,
        originalPrice: money(item.original_unit_price),
        unitCredit: money(item.credit_unit_price),
        lineTotal: money(item.credit_line_total),
      };
    }),
    money: canView
      ? {
          subtotal: returnMoney(ret.credit_subtotal),
          restockingLabel: restockingLabel(ret),
          restocking: `-${returnMoney(ret.restocking_total)}`,
          net: returnMoney(ret.net_credit_total),
          pending: returnCreditPending(ret.status),
        }
      : null,
    actions: {
      canSubmit: can.canSubmit,
      canDelete: can.canDelete,
      canRemind: can.canRemind,
      canBeginReview: can.canBeginReview,
      canReview: can.canReview,
      canSchedule: can.canSchedule,
      canMarkPickedUp: can.canMarkPickedUp,
      canPrice: can.canPrice,
      canClose: can.canClose,
    },
    review: can.canReview
      ? items.map((item) => {
          const start = reviewDecisionStart(item);
          return {
            id: item.id,
            description: item.description_snapshot,
            detail: `Condition: ${item.condition}${item.condition_notes ? ` – ${item.condition_notes}` : ""}${item.reason ? ` • Reason: ${item.reason}` : ""}`,
            requested: Number(item.qty_requested),
            uom: item.uom,
            flag: start.flag,
            reason: start.reason,
            acceptedQty: Number(start.accepted_qty),
            unitCredit: start.unit_credit,
          };
        })
      : null,
    pricing: can.canPrice
      ? pricingItems(items).map((item) => ({ id: item.id, description: item.description_snapshot, qty: Number(pricedQty(item)), unitPrice: Number(item.credit_unit_price) || 0 }))
      : null,
    url: `${site}/project/${ret.project_id}/returns`,
  };
  return { ret, items, detail };
}

/** What the return form needs: the project's suppliers, one supplier's delivered items still open to return, and the website's choices. */
export async function loadReturnBuilder(db: Db, userId: string, projectId: string, supplierId: string | undefined): Promise<z.input<typeof ReturnBuilder>> {
  const name = await projectName(db, projectId);
  const me = await viewer(db, userId, projectId);
  const [allowed, suppliers] = await Promise.all([mayCreate(db, projectId, me), loadReturnSuppliers(db, projectId)]);
  const blocked = !allowed
    ? "Only a General Contractor or Subcontractor that has joined this project can start a return."
    : suppliers.length === 0
      ? "No supplier has joined this project yet, so there is nobody to return material to."
      : null;
  const chosen = supplierId ?? (suppliers.length === 1 ? suppliers[0]?.orgId : undefined);
  if (chosen && !suppliers.some((supplier) => supplier.orgId === chosen)) throw apiError(400, "Choose a supplier on this project.");
  const items = chosen && !blocked ? await loadDeliveredItems(db, projectId, chosen) : [];
  const showPrices = !me.hidePricing;
  return {
    project: { id: projectId, name },
    blocked,
    suppliers: suppliers.map((supplier) => ({ id: supplier.orgId, name: supplier.supplierName })),
    supplierId: chosen ?? null,
    showPrices,
    items: items.map((item) => ({
      id: item.id,
      poNumber: item.po_number,
      description: item.description,
      available: Number(item.available),
      uom: item.uom,
      category: item.category,
      categoryLabel: CATEGORY_LABEL[item.category] ?? item.category.toUpperCase(),
      unitPrice: returnSourceUnitPrice(item, me),
    })),
    reasons: RETURN_REASONS.map((reason) => ({ value: reason, label: RETURN_REASON_DETAILS[reason].label, description: RETURN_REASON_DETAILS[reason].description })),
    wrongTypes: WRONG_TYPES.map((type) => ({ value: type, label: WRONG_TYPE_LABELS[type] })),
    conditions: RETURN_CONDITIONS.map((condition) => ({ value: condition, needsNotes: CONDITIONS_REQUIRING_NOTES.includes(condition) })),
    pickupTypes: [...PICKUP_TYPES],
    urgencies: [...URGENCY_OPTIONS],
  };
}

/** Submits a return to the supplier. The phone sends the lines and quantities; the descriptions and prices are read here. */
export async function submitNewReturn(db: Db, userId: string, input: z.infer<typeof CreateReturnInput>): Promise<string> {
  await projectName(db, input.id);
  const me = await viewer(db, userId, input.id);
  if (!(await mayCreate(db, input.id, me))) throw apiError(403, "Only a General Contractor or Subcontractor that has joined this project can start a return.");
  const suppliers = await loadReturnSuppliers(db, input.id);
  if (!suppliers.some((supplier) => supplier.orgId === input.supplierId)) throw apiError(400, "Choose a supplier on this project.");
  const delivered = new Map((await loadDeliveredItems(db, input.id, input.supplierId)).map((item) => [item.id, item]));
  if (new Set(input.items.map((item) => item.lineId)).size !== input.items.length) throw apiError(400, "An item was added twice.");
  const phone = formatPhone(input.contactPhone);
  if (!phone) throw apiError(400, "Enter a contact phone number.");
  const items = input.items.map((line) => {
    const source = delivered.get(line.lineId);
    if (!source) throw apiError(409, "One of these items is no longer available to return. Reload the list and try again.");
    if (line.qty > Number(source.available)) throw apiError(400, `Only ${source.available} ${source.uom} of "${source.description}" can still be returned.`);
    const draft = {
      qty_requested: line.qty,
      condition: line.condition as ReturnCondition,
      condition_notes: line.conditionNotes,
      reason: line.reason as ReturnReason,
      wrong_type: (line.reason === "Wrong" ? (line.wrongType ?? "") : "") as WrongType | "",
      reason_notes: line.reason === "Other" ? line.reasonNotes : "",
    };
    if (!returnItemComplete(draft)) throw apiError(400, `Finish the reason and condition for "${source.description}".`);
    return { id: source.id, po_id: source.po_id, description: source.description, uom: source.uom, unit_price: source.unit_price, ...draft };
  });
  return createReturn(db, {
    projectId: input.id,
    supplierOrgId: input.supplierId,
    orgId: me.orgId,
    userId,
    items,
    pickupType: input.pickupType as PickupType,
    urgency: input.urgency,
    pickupDate: input.pickupDate,
    contactName: input.contactName,
    contactPhone: phone,
    instructions: input.instructions || null,
  });
}

/** One of the page's buttons; each is refused unless the website would offer it to this company now. */
export async function runReturnAction(db: Db, userId: string, input: z.infer<typeof ReturnActionInput>, site: string): Promise<void> {
  const { detail } = await loadReturnDetail(db, userId, input.id, site);
  const can = detail.actions;
  const refuse = () => apiError(409, "This return has moved on. Reload it to see what can be done now.");
  switch (input.action) {
    case "submit":
      if (!can.canSubmit) throw refuse();
      return changeReturnStatus(db, input.id, "SUBMITTED");
    case "begin_review":
      if (!can.canBeginReview) throw refuse();
      return changeReturnStatus(db, input.id, "SUPPLIER_REVIEW");
    case "reject":
      if (!can.canReview) throw refuse();
      return rejectReturn(db, input.id);
    case "schedule":
      if (!can.canSchedule) throw refuse();
      if (!input.pickupDate) throw apiError(400, "Choose the pickup day.");
      return scheduleReturn(db, input.id, input.pickupDate);
    case "picked_up":
      if (!can.canMarkPickedUp) throw refuse();
      return changeReturnStatus(db, input.id, "PICKED_UP");
    case "close":
      if (!can.canClose) throw refuse();
      return changeReturnStatus(db, input.id, "CLOSED");
    case "remind": {
      if (!can.canRemind) throw refuse();
      const sent = await db.rpc("send_nudge", { _entity_type: "return", _entity_id: input.id });
      if (sent.error) {
        if (sent.error.message.includes("cooldown:")) throw apiError(409, sent.error.message.replace("cooldown:", "").trim());
        throw sent.error;
      }
    }
  }
}

export async function removeDraftReturn(db: Db, userId: string, id: string, site: string): Promise<void> {
  const { detail } = await loadReturnDetail(db, userId, id, site);
  if (!detail.actions.canDelete) throw apiError(409, "Only your company's own draft return can be deleted.");
  await deleteReturn(db, id);
}

/** The supplier's review of every item, then Approved. */
export async function saveReturnReview(db: Db, userId: string, input: z.infer<typeof ReviewReturnInput>, site: string): Promise<void> {
  const { items, detail } = await loadReturnDetail(db, userId, input.id, site);
  if (!detail.actions.canReview) throw apiError(409, "This return is no longer waiting for your review.");
  const wrong = reviewProblem(items, input.items, input.restockingType, input.restockingValue);
  if (wrong) throw apiError(400, wrong);
  const decisions: Record<string, ReviewDecision> = {};
  for (const line of input.items) decisions[line.id] = { flag: line.returnable ? "Yes" : "No", reason: line.reason, accepted_qty: line.acceptedQty, unit_credit: line.unitCredit };
  await approveReturnReview(db, input.id, items, decisions, { type: input.restockingType as RestockingType, value: input.restockingType === "None" ? 0 : input.restockingValue });
}

/** The supplier's final credit after pickup, then Priced. */
export async function saveReturnPricing(db: Db, userId: string, input: z.infer<typeof PriceReturnInput>, site: string): Promise<void> {
  const { items, detail } = await loadReturnDetail(db, userId, input.id, site);
  if (!detail.actions.canPrice) throw apiError(409, "This return is not waiting for your pricing.");
  const wanted = pricingItems(items);
  const prices: Record<string, number> = {};
  for (const line of input.prices) prices[line.id] = line.unitPrice;
  if (wanted.some((item) => !(Number(prices[item.id]) > 0))) throw apiError(400, "Enter a unit price for every returnable item.");
  if (input.prices.some((line) => !wanted.some((item) => item.id === line.id))) throw apiError(400, "One of these items isn't being returned.");
  const wrong = restockingProblem(input.restockingType, input.restockingValue);
  if (wrong) throw apiError(400, wrong);
  await priceReturn(db, input.id, items, prices, { type: input.restockingType as RestockingType, value: input.restockingType === "None" ? 0 : input.restockingValue });
}

/** A refusal written for the person (a blocked save, a database rule) travels to the phone as it is; anything else stays an error. */
export function returnRefusal(error: unknown): unknown {
  const known = error as { code?: string; message?: string; status?: number };
  if (known.code === "P0001" && known.message) return apiError(409, known.message);
  if (known.code === "42501") return apiError(403, "Your account isn't allowed to do this.");
  if (error instanceof Error && !("code" in error) && !("status" in error) && /blocked|Decide every item/.test(error.message)) return apiError(409, error.message);
  return error;
}
