import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { crewPricingSent } from "@/lib/agreementStatus";
import { apiError } from "@/lib/api-route";
import { historyLine, materialQuantity, type OrderDetail, type OrderRow, pricingLabel, type ProjectOrders, teamStatus, workDay } from "@/lib/api-schemas/orders";
import { loadChangeOrderList, type ChangeOrderWithMembers } from "@/lib/changeOrdersData";
import { coTrail } from "@/lib/coApprovalDisplay";
import { correctionLabel, primaryCorrection, type OrderCorrection } from "@/lib/coCorrection";
import { coAbbrev, coLabel } from "@/lib/coLabel";
import { CO_BILL_LABEL, coAmountOf, coListFilters, coListRules, coMoney, coMoneyTiles, coRowAge, coRowText, coSortForViewer } from "@/lib/coListView";
import { fixedWorkCompletedOn, fixedWorkStatus } from "@/lib/fixedWork";
import { orderWorkProgress } from "@/lib/orderWorkProgress";
import { myCompanies } from "@/lib/phone-project.server";
import { TM_WORK_STATUS_LABEL, tmWorkStatus } from "@/lib/tmWorkspace";
import { typedOrderScope, typedOrderTotal } from "@/lib/typedOrderScope";
import type { ChangeOrder, COEquipmentItem, COLaborEntry, COLineItem, COMaterialItem, COStatus } from "@/types/changeOrder";

type Db = SupabaseClient<Database>;
type Row = z.input<typeof OrderRow>;
type Sheet = NonNullable<z.input<typeof OrderDetail>["sheet"]>;
type RoleCode = "GC" | "TC" | "FC";

const ROLE_NAME: Record<RoleCode, string> = { GC: "General Contractor", TC: "Subcontractor", FC: "Crew" };
const money2 = (value: number) => `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export interface OrderViewer {
  orgId: string;
  orgType: string;
  orgIds: string[];
  coV4: boolean;
}

/**
 * The company a person looks at orders as: the one named first (an order's reviewer, then its sender), else
 * their company that has joined the project, else their first company — and whether it reads the masked views.
 */
export async function orderViewer(db: Db, userId: string, projectId: string, prefer: (string | null)[] = []): Promise<OrderViewer> {
  const { orgs, orgIds } = await myCompanies(db, userId);
  if (orgs.length === 0) throw apiError(403, "Your account isn't part of a company yet.");
  let org = prefer.map((id) => orgs.find((entry) => entry.id === id)).find((entry) => !!entry);
  if (!org) {
    const joined = await db
      .from("project_participants")
      .select("organization_id")
      .eq("project_id", projectId)
      .eq("invite_status", "ACCEPTED")
      .in("organization_id", orgIds);
    if (joined.error) throw joined.error;
    const joinedIds = new Set(joined.data.map((row) => row.organization_id));
    org = orgs.find((entry) => joinedIds.has(entry.id)) ?? orgs[0]!;
  }
  const flag = await db.from("co_v4_feature_flags").select("enabled").eq("org_id", org.id).eq("flag", "co_v4").maybeSingle();
  return { orgId: org.id, orgType: org.type.toUpperCase(), orgIds, coV4: !flag.error && flag.data?.enabled === true };
}

/** Each role by its company's name when one company holds it on the project, otherwise in full words. */
export async function roleNames(db: Db, projectId: string): Promise<Record<RoleCode, string>> {
  const participants = await db.from("project_participants").select("organization_id, role").eq("project_id", projectId).eq("invite_status", "ACCEPTED");
  if (participants.error) throw participants.error;
  const ids = [...new Set(participants.data.map((row) => row.organization_id))];
  const companies = ids.length ? await db.from("organizations").select("id, name").in("id", ids) : { data: [], error: null };
  if (companies.error) throw companies.error;
  const name = new Map(companies.data.map((row) => [row.id, row.name]));
  const names = { ...ROLE_NAME };
  for (const code of ["GC", "TC", "FC"] as const) {
    const holders = [...new Set(participants.data.filter((row) => row.role === code).map((row) => row.organization_id))];
    const only = holders.length === 1 ? name.get(holders[0]!) : null;
    if (only) names[code] = only;
  }
  return names;
}

async function withCorrections(db: Db, projectId: string, orgId: string, items: ChangeOrderWithMembers[]): Promise<ChangeOrderWithMembers[]> {
  const corrections = await db.from("co_corrections").select("*").eq("project_id", projectId);
  if (corrections.error) throw corrections.error;
  const rows = corrections.data as unknown as OrderCorrection[];
  return items.map((co) => ({ ...co, correction: primaryCorrection(rows.filter((row) => row.co_id === co.id), orgId) }));
}

const trailOf = (co: ChangeOrderWithMembers) => {
  const trail = coTrail(co.status as COStatus, co.pricing_readiness, co.kept_internal, co.crew_handoff);
  return { reached: trail.reached, pending: trail.pending, closed: trail.closed, label: trail.label, tone: trail.tone };
};

const billingOf = (co: ChangeOrderWithMembers, approved: boolean): string | null => {
  if (!approved || !co.billing_state) return null;
  const label = CO_BILL_LABEL[co.billing_state] ?? "Other";
  return co.billing_state === "invoiced" || co.billing_state === "partly_paid" ? `${label} · ${money2(co.billed_amount ?? 0)}` : label;
};

/** A project's orders the way the website's list shows them to this company: same amounts, trail, filters and order. */
export async function loadProjectOrders(db: Db, userId: string, projectId: string, site: string, now: Date): Promise<z.input<typeof ProjectOrders>> {
  const project = await db.from("projects").select("id, name, contract_mode").eq("id", projectId).maybeSingle();
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  const viewer = await orderViewer(db, userId, projectId);
  const loaded = await loadChangeOrderList(db, { projectId, orgId: viewer.orgId, coV4: viewer.coV4 });
  const orders = await withCorrections(db, projectId, viewer.orgId, loaded.items);

  const docType = project.data.contract_mode === "tm" ? ("WO" as const) : ("CO" as const);
  const abbrev = coAbbrev(docType);
  const rules = coListRules(viewer.orgId, viewer.orgType);
  const filters = coListFilters(orders, rules);
  const m = coMoney(orders, now);

  const rows: Row[] = coSortForViewer(orders, rules).map((co) => {
    const approved = rules.isApproved(co);
    const closed = co.status === "withdrawn" || co.status === "rejected";
    const text = coRowText(co);
    const age = coRowAge(co, now);
    return {
      id: co.id,
      number: co.co_number?.trim() || null,
      title: co.title?.trim() || co.co_number?.trim() || "Untitled",
      summary: text.summary,
      scope: text.scopeNames.length ? text.scopeNames.join(" · ") : null,
      pricing: pricingLabel(co.pricing_type),
      trail: trailOf(co),
      amount: coAmountOf(co),
      cost: typeof co.my_cost === "number" && co.my_cost > 0 ? co.my_cost : null,
      billing: billingOf(co, approved),
      age: age.label,
      stale: age.stale,
      yourMove: rules.awaitsMyAction(co) && !approved && !closed,
      closed,
      correction: correctionLabel(co.correction),
      filters: filters.filter((filter) => filter.key !== "all" && rules.matches(co, filter.key)).map((filter) => filter.key),
      work: orderWorkProgress({
        pricingType: co.pricing_type,
        completedAt: co.completed_at,
        workStartedAt: co.work_started_at,
        hasLoggedWork: co.has_logged_work === true,
        items: co.work_items ?? [],
      }),
    };
  });

  return {
    project: { id: project.data.id, name: project.data.name },
    title: coLabel(docType, true),
    abbrev,
    hero: orders.length
      ? {
          label: `Approved ${abbrev} value`,
          approved: m.approvedTotal,
          requested: m.requestedTotal,
          approvedPercent: Math.round(m.approvedPct),
          caption: `${Math.round(m.approvedPct)}% approved · ${m.approvedCount} signed off · ${m.openCount} open`,
          averageAge: m.avgAge !== null ? `${m.avgAge}d` : "—",
          open: m.openCount,
        }
      : null,
    tiles: orders.length ? coMoneyTiles(m, abbrev) : [],
    filters,
    orders: rows,
    url: `${site}/project/${projectId}/change-orders`,
    // The website shows saved quotes on a remodel project's list only.
    ...(docType === "WO" && ["GC", "TC", "FC"].includes(viewer.orgType) ? { quotes: { label: "Quotes / proposals", count: (await db.from("co_proposals").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("org_id", viewer.orgId)).count ?? 0 } } : {}),
  };
}

interface SheetInput {
  db: Db;
  viewer: OrderViewer;
  header: ChangeOrder;
  lineItems: COLineItem[];
  labor: COLaborEntry[];
  materials: COMaterialItem[];
  equipment: COEquipmentItem[];
  collaborators: { organization_id: string; status: string }[];
  /** The price this company would send or has agreed, from the shared order totals. */
  current: number;
  materialsBy: RoleCode;
  equipmentBy: RoleCode;
}

/**
 * The order's page beyond its review buttons, limited to what the website's own sheet for this company holds:
 * no private cost of another company, no crew price for a General Contractor, no upstream price for a Crew.
 */
export async function orderSheet(input: SheetInput) {
  const { db, viewer, header, lineItems, labor, materials, equipment, collaborators } = input;
  const isGC = viewer.orgType === "GC";
  const isFC = viewer.orgType === "FC";
  const role: RoleCode = isGC ? "GC" : isFC ? "FC" : "TC";
  const live = collaborators.filter((entry) => entry.status !== "removed");

  const [listed, names, activity] = await Promise.all([
    loadChangeOrderList(db, { projectId: header.project_id, orgId: viewer.orgId, coV4: viewer.coV4, onlyCoId: header.id }),
    roleNames(db, header.project_id),
    db.from("co_activity").select("id, actor_role, action, detail, amount, created_at").eq("co_id", header.id).order("created_at", { ascending: false }).limit(50),
  ]);
  if (activity.error) throw activity.error;
  const mine = listed.items[0];

  const teamIds = [...new Set([header.org_id, header.assigned_to_org_id, ...live.map((entry) => entry.organization_id)].filter((id): id is string => !!id))];
  const companies = teamIds.length ? await db.from("organizations").select("id, name, type").in("id", teamIds) : { data: [], error: null };
  if (companies.error) throw companies.error;
  const company = new Map(companies.data.map((row) => [row.id, row]));
  const roleOf = (type: string | null | undefined) => ROLE_NAME[type as RoleCode] ?? "Company";

  const crewSent = crewPricingSent(header.pricing_type, live, header.status);
  const scope = typedOrderScope(lineItems, labor, {
    isGC,
    isFC,
    orgId: viewer.orgId,
    fixed: header.pricing_type === "fixed",
    crewSent,
    upstreamSubmitted: !!header.submitted_at,
  });
  const total = typedOrderTotal(header, input.current, isFC, mine ? coAmountOf(mine) : 0);
  const approved = mine ? coListRules(viewer.orgId, viewer.orgType).isApproved(mine) : false;
  const work =
    header.pricing_type === "fixed"
      ? fixedWorkStatus(header)
      : tmWorkStatus(header.completed_at, labor.length > 0 || materials.length > 0 || equipment.length > 0);

  const team: Sheet["team"] = teamIds.flatMap((id) => {
    const entry = company.get(id);
    if (!entry) return [];
    const collaborator = live.find((row) => row.organization_id === id);
    return [
      {
        id,
        name: entry.name,
        role: roleOf(String(entry.type)),
        status: teamStatus({
          isCreator: id === header.org_id,
          isAssigned: id === header.assigned_to_org_id,
          collaboratorStatus: collaborator?.status ?? null,
          keptInternalDraft:
            header.created_by_role === "TC" && header.kept_internal === true && ["draft", "shared", "work_in_progress", "closed_for_pricing"].includes(header.status),
        }),
      },
    ];
  });

  const sheet: Sheet = {
    totalLabel: total.label,
    total: Number.isFinite(total.amount) ? Math.round(total.amount * 100) / 100 : null,
    cost: mine && typeof mine.my_cost === "number" && mine.my_cost > 0 && !isGC ? mine.my_cost : null,
    billing: mine ? billingOf(mine, approved) : null,
    maximum: header.pricing_type === "nte" && !isFC && header.nte_cap != null && Number(header.nte_cap) > 0 ? Number(header.nte_cap) : null,
    work: {
      label: TM_WORK_STATUS_LABEL[work],
      step: work === "completed" ? 2 : work === "in_progress" ? 1 : 0,
      startedOn: workDay(header.work_started_at),
      finishBy: workDay(header.estimated_finish_date),
      completedOn: header.pricing_type === "fixed" ? fixedWorkCompletedOn(header) : workDay(header.completed_at),
    },
    itemsCompleted: lineItems.filter((item) => item.approval_status !== "rejected" && !!item.completed_at).length,
    materialsBy: names[input.materialsBy],
    materials: materials.map((item) => ({ id: item.id, description: item.description, quantity: materialQuantity(item.quantity, item.uom) })),
    equipmentBy: names[input.equipmentBy],
    equipment: equipment.map((item) => ({ id: item.id, description: item.description, note: item.duration_note?.trim() || null })),
    team,
    history: activity.data.map((entry) => historyLine(entry, role, names)),
  };

  return {
    sheet,
    trail: mine ? trailOf(mine) : null,
    items: new Map(
      scope.map((item) => [
        item.id,
        {
          review: item.review ?? null,
          amount: item.amount ?? null,
          hours: item.hours != null && item.hours > 0 ? item.hours : null,
          completedOn: workDay(lineItems.find((row) => row.id === item.id)?.completed_at),
        },
      ]),
    ),
  };
}
