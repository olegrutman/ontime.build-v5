import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import {
  fullAddress,
  overviewAttention,
  overviewCards,
  overviewHero,
  overviewMenu,
  type ProjectOverview,
} from "@/lib/api-schemas/project-overview";
import { kindLabel, roleLabel } from "@/lib/api-schemas/projects";
import type { CanonicalKpiExtras } from "@/lib/canonicalKpi";
import { crewBudgetComparison, EMPTY_CREW_BUDGET, withCrewSpending, type CrewBudget } from "@/lib/crewTracker";
import { CREW_EQUIPMENT_CATEGORY, equipmentCardSub, equipmentSummary, withEquipmentSpending } from "@/lib/equipmentCost";
import { equipmentCompanyOn } from "@/lib/equipmentCostData";
import { money as ledgerMoney } from "@/lib/kpiLedger";
import { ownerPriceCopy, ownerPriceMissing } from "@/lib/ownerPriceData";
import { fieldOperationsAttention, fieldOperationsNeedsAttention, type FieldOperationsRole } from "@/lib/fieldOperations";
import { apiError } from "@/lib/api-route";
import { fcOverviewWarnings, gcOverviewWarnings, overviewOrderCounts, projectHeaderHealth, tcOverviewWarnings } from "@/lib/overviewWarnings";
import { fieldOperationsCard, fieldOperationsRows } from "@/lib/phone-home.server";
import {
  deriveProjectFinancials,
  emptyProjectFinancialsState,
  loadProjectFinancials,
  stateSink,
  type Contract,
} from "@/lib/projectFinancialsData";
import { loadSidebarAttention } from "@/lib/sidebarAttention";
import type { z } from "zod/v4";

type Db = SupabaseClient<Database>;
type Overview = z.input<typeof ProjectOverview>;

interface Org {
  id: string;
  name: string;
  type: string;
}

/** The person's companies, oldest membership first, as the website orders them. */
export async function myCompanies(db: Db, userId: string): Promise<{ orgs: Org[]; orgIds: string[] }> {
  const roles = await db
    .from("user_org_roles")
    .select("organization_id, organization:organizations(id, name, type)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (roles.error) throw roles.error;
  const orgs = roles.data.flatMap((row) => (row.organization ? [{ id: row.organization.id, name: row.organization.name, type: String(row.organization.type) }] : []));
  return { orgs, orgIds: roles.data.map((row) => row.organization_id) };
}

/** Every company that has joined the project, the person's own marked; one the caller may not read stays off the list. */
export async function joinedCompanies(db: Db, projectId: string, mine: Set<string>) {
  const participants = await db
    .from("project_participants")
    .select("organization_id, role, invited_at")
    .eq("project_id", projectId)
    .eq("invite_status", "ACCEPTED")
    .order("invited_at", { ascending: true })
    .order("id");
  if (participants.error) throw participants.error;
  const companyIds = [...new Set(participants.data.map((row) => row.organization_id))];
  const companies = companyIds.length ? await db.from("organizations").select("id, name").in("id", companyIds) : { data: [], error: null };
  if (companies.error) throw companies.error;
  const nameById = new Map(companies.data.map((row) => [row.id, row.name]));
  const seen = new Set<string>();
  return participants.data.flatMap((row) => {
    const name = nameById.get(row.organization_id);
    if (!name || seen.has(row.organization_id)) return [];
    seen.add(row.organization_id);
    return [{ id: row.organization_id, name, role: roleLabel(row.role), isMine: mine.has(row.organization_id) }];
  });
}

// The other side of a contract, by name, with the website's fallbacks.
function otherParty(contract: Contract | undefined, orgId: string | undefined, fallback: string, preferTo: boolean): string {
  if (!contract) return fallback;
  if (orgId && contract.from_org_id === orgId) return contract.to_org_name || fallback;
  if (orgId && contract.to_org_id === orgId) return contract.from_org_name || fallback;
  return (preferTo ? contract.to_org_name || contract.from_org_name : contract.from_org_name || contract.to_org_name) || fallback;
}

async function openRfiCount(db: Db, projectId: string): Promise<number> {
  // The website's Overview looks at the ten newest RFIs.
  const rfis = await db.from("project_rfis").select("id, status").eq("project_id", projectId).order("created_at", { ascending: false }).limit(10);
  if (rfis.error) throw rfis.error;
  return rfis.data.filter((rfi) => rfi.status === "open" || rfi.status === "in_review").length;
}

async function projectOrderStatuses(db: Db, projectId: string): Promise<string[]> {
  const rows: string[] = [];
  for (let start = 0; ; start += 1000) {
    const page = await db.from("change_orders").select("id, status").eq("project_id", projectId).order("id").range(start, start + 999);
    if (page.error) throw page.error;
    rows.push(...page.data.map((row) => String(row.status ?? "")));
    if (page.data.length < 1000) return rows;
  }
}

/** Equipment this company logged on the project: the amount for the ledger (a Crew's is already inside its Crew Tracker spending) and the Overview row. */
async function equipmentSpend(db: Db, projectId: string, orgs: Org[], today: string) {
  const orgId = await equipmentCompanyOn(db, projectId, orgs.map((org) => org.id));
  if (!orgId) return { spend: 0, row: null };
  const entries = await db
    .from("actual_cost_entries")
    .select("total_amount, cost_category, tracker_category, entry_date, rental_start, rental_end")
    .eq("organization_id", orgId)
    .eq("project_id", projectId)
    .or(`cost_category.eq.equipment,tracker_category.eq."${CREW_EQUIPMENT_CATEGORY}"`);
  if (entries.error) throw entries.error;
  const summary = equipmentSummary(entries.data, today);
  const isCrew = orgs.find((org) => org.id === orgId)?.type === "FC";
  return { spend: isCrew ? 0 : summary.total, row: { key: "equipment", title: "Equipment cost", value: ledgerMoney(summary.total), detail: equipmentCardSub(summary) } };
}

/** A Crew's private spending against its own budget: the forecast and what was actually spent. */
export async function crewSpending(db: Db, projectId: string, orgs: Org[]) {
  const crewIds = orgs.filter((org) => org.type === "FC").map((org) => org.id);
  if (crewIds.length === 0) return crewBudgetComparison([], EMPTY_CREW_BUDGET);
  const access = await db
    .from("project_participants")
    .select("organization_id")
    .eq("project_id", projectId)
    .eq("invite_status", "ACCEPTED")
    .in("organization_id", crewIds);
  if (access.error) throw access.error;
  const orgId = access.data[0]?.organization_id;
  if (!orgId) return crewBudgetComparison([], EMPTY_CREW_BUDGET);
  const [budget, entries] = await Promise.all([
    db.from("crew_project_budgets").select("*").eq("organization_id", orgId).eq("project_id", projectId).maybeSingle(),
    db.from("actual_cost_entries").select("total_amount, tracker_category, cost_type").eq("organization_id", orgId).eq("project_id", projectId),
  ]);
  if (budget.error) throw budget.error;
  if (entries.error) throw entries.error;
  return crewBudgetComparison(entries.data, (budget.data as unknown as CrewBudget | null) ?? EMPTY_CREW_BUDGET);
}

/** A Crew's own contract, invoices and orders: scope and status, never another company's prices. */
export async function crewOwn(db: Db, projectId: string, orgId: string) {
  const contracts = await db
    .from("project_contracts")
    .select("id, contract_sum, from_org_id, to_org_id, from_role, to_role, trade, from_org:organizations!project_contracts_from_org_id_fkey(name), to_org:organizations!project_contracts_to_org_id_fkey(name)")
    .eq("project_id", projectId)
    .or(`from_org_id.eq.${orgId},to_org_id.eq.${orgId}`);
  if (contracts.error) throw contracts.error;
  const all = contracts.data;
  const rows = all.filter((c) => c.trade !== "Work Order" && c.trade !== "Work Order Labor");
  const primary =
    rows.find((c) => c.from_org_id === orgId && c.from_role === "Crew") ||
    rows.find((c) => c.from_org_id === orgId) ||
    rows.find((c) => c.to_role === "Crew") ||
    rows[0] ||
    null;
  const contractIds = all.map((c) => c.id);

  const [invoices, owned, collab] = await Promise.all([
    contractIds.length
      ? db.from("invoices").select("id, status, total_amount").eq("project_id", projectId).in("contract_id", contractIds)
      : Promise.resolve({ data: [] as { id: string; status: string; total_amount: number | null }[], error: null }),
    db.from("change_orders_role_view").select("id, status").eq("project_id", projectId).eq("org_id", orgId),
    db
      .from("change_order_collaborators")
      .select("co_id, status, change_orders!inner(id, status, project_id)")
      .eq("organization_id", orgId)
      .eq("change_orders.project_id", projectId)
      .neq("status", "rejected"),
  ]);
  if (invoices.error) throw invoices.error;
  if (owned.error) throw owned.error;
  if (collab.error) throw collab.error;

  const orders = new Map<string, { status: string; inputRequested: boolean }>();
  for (const row of owned.data) if (row.id) orders.set(row.id, { status: String(row.status ?? ""), inputRequested: false });
  for (const row of collab.data) {
    const order = row.change_orders;
    if (order && !orders.has(order.id)) orders.set(order.id, { status: String(order.status ?? ""), inputRequested: row.status === "active" });
  }
  const list = [...orders.values()];
  const settled = ["approved", "completed", "contracted", "rejected"];
  const pendingInvoices = invoices.data.filter((invoice) => ["SUBMITTED", "APPROVED"].includes(invoice.status));
  const invoiced = invoices.data
    .filter((invoice) => ["SUBMITTED", "APPROVED", "PAID"].includes(invoice.status))
    .reduce((sum, invoice) => sum + (invoice.total_amount || 0), 0);
  const contractValue = typeof primary?.contract_sum === "number" && Number.isFinite(primary.contract_sum) ? Number(primary.contract_sum) : null;
  const completed = list.filter((order) => order.status === "completed").length;
  return {
    primary,
    hasContract: contractValue !== null,
    remainingToEarn: contractValue !== null ? Math.max(0, contractValue - invoiced) : null,
    invoicedPct: contractValue !== null && contractValue > 0 ? Math.min(100, Math.round((invoiced / contractValue) * 100)) : null,
    workOrderPct: list.length > 0 ? Math.round((completed / list.length) * 100) : null,
    pendingInvoiceCount: pendingInvoices.length,
    pendingInvoiceAmount: pendingInvoices.reduce((sum, invoice) => sum + (invoice.total_amount || 0), 0),
    counts: overviewOrderCounts(list.map((order) => order.status)),
    inputRequested: list.filter((order) => order.inputRequested && !settled.includes(order.status)).length,
  };
}

/** The project Overview for the signed-in person's company, built from the website's own loaders and rules. */
export async function loadProjectOverview(db: Db, userId: string, projectId: string, today: string, site: string): Promise<Overview> {
  const [project, { orgs, orgIds }, designated] = await Promise.all([
    db.from("projects").select("id, name, status, project_type, address, city, state, zip, contract_mode").eq("id", projectId).maybeSingle(),
    myCompanies(db, userId),
    db.from("project_designated_suppliers").select("id").eq("project_id", projectId).eq("user_id", userId).eq("status", "active").maybeSingle(),
  ]);
  if (project.error) throw project.error;
  if (designated.error) throw designated.error;
  if (!project.data) throw apiError(404, "Project not found");
  const row = project.data;

  // The website draws a project for the person's Supplier company when they have one, else their first company.
  const first = orgs[0];
  const current = orgs.find((org) => org.type === "SUPPLIER") ?? first;
  const isSupplier = current?.type === "SUPPLIER" || !!designated.data;
  const isCrew = current?.type === "FC";
  const isSub = current?.type === "TC";
  const isTM = row.contract_mode === "tm";
  const orderWord = isTM ? ("WO" as const) : ("CO" as const);
  const projectUrl = `${site}/project/${row.id}`;

  const [features, badges, companies] = await Promise.all([
    first ? db.rpc("get_org_features", { p_org_id: first.id }) : Promise.resolve({ data: [], error: null }),
    loadSidebarAttention(db, row.id, first?.id),
    joinedCompanies(db, row.id, new Set(orgIds)),
  ]);
  if (features.error) throw features.error;

  const base = {
    viewer: { kind: isSupplier ? "Supplier" : (roleLabel(current?.type) ?? "Company"), company: current?.name ?? null },
    menu: overviewMenu({ isTM, isSupplier, isCrew }, (features.data ?? []) as { feature_key: string; enabled: boolean }[], badges, projectUrl),
    companies,
  };
  const projectFacts = {
    id: row.id,
    name: row.name,
    address: fullAddress(row.address, row.city, row.state, row.zip),
    status: row.status || "draft",
    kind: kindLabel(row.project_type),
    workOrders: isTM,
    url: projectUrl,
  };

  // A Supplier's Overview is built on materials, which the app does not have yet.
  if (isSupplier || !current) {
    return { ...base, project: { ...projectFacts, headerHealth: null }, notice: null, hero: null, attention: [], field: null, cards: [], more: [] };
  }

  const state = emptyProjectFinancialsState(false);
  await loadProjectFinancials(db, { projectId: row.id, userId, orgIds }, stateSink(state));
  const money = { ...state, ...deriveProjectFinancials(state) };

  const role: FieldOperationsRole = isCrew ? "FC" : isSub ? "TC" : "GC";
  const [fieldRows, orderStatuses, openRfis] = await Promise.all([
    fieldOperationsRows(db, [{ id: row.id, name: row.name }], role, [...orgIds].filter(Boolean).sort(), first!.id, today),
    isCrew ? Promise.resolve([]) : projectOrderStatuses(db, row.id),
    isCrew ? Promise.resolve(0) : openRfiCount(db, row.id),
  ]);
  const model = fieldRows[0]?.model ?? null;
  const fieldWarnings = model ? fieldOperationsAttention(model) : [];
  const fieldCard = model ? fieldOperationsCard(fieldRows, role, 1, site).rows[0] : undefined;
  const field =
    model && fieldCard
      ? {
          needsAttention: fieldOperationsNeedsAttention(model),
          updates: model.todayItems.length,
          hours: model.todayHours,
          blockers: model.todayBlockers.length,
          materials: model.todayMaterials.length,
          row: fieldCard,
        }
      : null;
  const fieldLine = model ? `Field: ${model.healthLabel}` : null;
  const headerHealth = projectFacts.status === "active" ? projectHeaderHealth(money) : null;
  const equipmentRow = await equipmentSpend(db, row.id, orgs, today);
  const ownerMissing = ownerPriceMissing(money.ownerContractValue);
  // Only the General Contractor on this project keeps an owner price and owner billings.
  const ownerRow = orgs.some((org) => org.id === money.gcOrgId && org.type === "GC")
    ? [{ key: "owner", title: "Owner price", value: ownerMissing ? "Not set" : `$${Number(money.ownerContractValue).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`, detail: ownerPriceCopy(ownerMissing) }]
    : [];
  const shared = { ...base, project: { ...projectFacts, headerHealth }, field, more: [...ownerRow, ...(equipmentRow.row ? [equipmentRow.row] : [])] };

  if (isCrew) {
    const [spending, own] = await Promise.all([crewSpending(db, row.id, orgs), crewOwn(db, row.id, first!.id)]);
    const ledger = withCrewSpending(money.ledger, spending.totalActual, spending.forecast);
    const hirer = otherParty(
      own.primary
        ? ({ from_org_id: own.primary.from_org_id, to_org_id: own.primary.to_org_id, from_org_name: own.primary.from_org?.name ?? null, to_org_name: own.primary.to_org?.name ?? null } as Contract)
        : (money.downstreamContract ?? money.upstreamContract),
      first!.id,
      "Subcontractor",
      false,
    );
    const extras: CanonicalKpiExtras = {
      crewForecastCost: spending.forecast,
      crewActualSpending: spending.totalActual,
      billsTo: hirer,
      paidParties: "crew costs",
      approvedCOCount: own.counts.approved,
      pendingCOCount: own.counts.pending,
      coWord: orderWord,
    };
    return {
      ...shared,
      notice: own.hasContract
        ? null
        : `Contract not set yet. ${hirer} has not set your contract value for this project. Dollar figures appear once ${hirer} sets the value.`,
      hero: null,
      attention: overviewAttention(
        [
          ...fieldWarnings,
          ...fcOverviewWarnings({
            pendingInvoiceCount: own.pendingInvoiceCount,
            pendingInvoiceAmount: own.pendingInvoiceAmount,
            tcName: hirer,
            isTM,
            remainingToEarn: own.remainingToEarn,
            progressPct: isTM ? own.workOrderPct : own.hasContract ? own.invoicedPct : null,
            inputRequested: own.inputRequested,
            pendingOrders: own.counts.pending,
          }),
        ],
        projectUrl,
      ),
      cards: overviewCards(ledger, extras),
    };
  }

  const equipment = equipmentRow.spend;
  const ledger = withEquipmentSpending(money.ledger, equipment);
  const counts = overviewOrderCounts(orderStatuses);

  if (isSub) {
    const hirer = otherParty(money.upstreamContract, first!.id, "General Contractor", false);
    const crew = money.downstreamContract ? otherParty(money.downstreamContract, first!.id, "", true) : "";
    return {
      ...shared,
      notice: null,
      hero: overviewHero(ledger, { roleLabel: hirer, isTM, orderWord, field: fieldLine }),
      attention: overviewAttention(
        [
          ...fieldWarnings,
          ...tcOverviewWarnings({
            receivablesPendingAmount: money.receivablesPendingAmount,
            receivablesPendingCount: money.receivablesPendingCount,
            gcName: hirer,
            payablesPendingAmount: money.payablesPendingAmount,
            payablesPendingCount: money.payablesPendingCount,
            fcName: crew,
            openRfis,
            pendingOrders: counts.pending,
            isTM,
          }),
        ],
        projectUrl,
      ),
      cards: overviewCards(ledger, {
        equipmentSpend: equipment,
        billsTo: hirer,
        paidParties: `${crew || "Crew"} + suppliers`,
        approvedCOCount: counts.approved,
        pendingCOCount: counts.pending,
        coWord: orderWord,
      }),
    };
  }

  const sub = otherParty(money.upstreamContract, first!.id, "Subcontractor", true);
  return {
    ...shared,
    notice: null,
    hero: overviewHero(ledger, { roleLabel: "owner", isTM: false, orderWord, field: fieldLine }),
    attention: overviewAttention(
      [
        ...fieldWarnings,
        ...gcOverviewWarnings({
          pendingPayableCount: money.payablesPendingCount,
          pendingPayableAmount: money.payablesPendingAmount,
          tcName: sub,
          matPending: money.materialOrderedPending,
          openRfis,
          pendingOrders: counts.pending,
          isTM,
        }),
      ],
      projectUrl,
    ),
    cards: overviewCards(ledger, {
      equipmentSpend: equipment,
      billsTo: "owner",
      paidParties: `${sub} + suppliers`,
      approvedCOCount: counts.approved,
      pendingCOCount: counts.pending,
      coWord: orderWord,
    }),
  };
}
