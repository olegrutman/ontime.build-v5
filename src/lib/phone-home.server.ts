import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import type { OrgType } from "@/lib/api-schemas/home";
import {
  loadDashboardData,
  type AttentionItem,
  type FinancialSummary,
  type PendingInvite,
  type ProjectFinancialDetail,
  type ProjectWithDetails,
  type RecentDoc,
} from "@/lib/dashboardData";
import {
  buildFieldOperationsModel,
  fieldOperationsGroup,
  fieldOperationsNeedsAttention,
  fieldOperationsReportedToday,
  fieldOperationsTodayStatus,
  type FieldOperationsItem,
  type FieldOperationsModel,
  type FieldOperationsReport,
  type FieldOperationsRole,
} from "@/lib/fieldOperations";

type Db = SupabaseClient<Database>;

export interface CurrentOrg {
  id: string;
  name: string;
  type: OrgType;
}

/** The company the website's dashboard is drawn for: the person's first one. */
export async function currentCompany(db: Db, userId: string): Promise<{ org: CurrentOrg | null; orgIds: string[] }> {
  const roles = await db
    .from("user_org_roles")
    .select("organization_id, organization:organizations(id, name, type)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (roles.error) throw roles.error;
  const first = roles.data.find((row) => row.organization)?.organization;
  return {
    org: first ? { id: first.id, name: first.name, type: first.type as OrgType } : null,
    orgIds: [...new Set(roles.data.map((row) => row.organization_id))].sort(),
  };
}

export interface DashboardSnapshot {
  projects: ProjectWithDetails[];
  attentionItems: AttentionItem[];
  pendingInvites: PendingInvite[];
  financialDocs: RecentDoc[];
  financials: FinancialSummary | null;
  projectFinancials: ProjectFinancialDetail[];
}

/** Runs the website's own dashboard calculation as the caller, so the phone prints the same numbers. */
export async function dashboardSnapshot(db: Db, org: CurrentOrg, userId: string): Promise<DashboardSnapshot> {
  const snapshot: DashboardSnapshot = {
    projects: [],
    attentionItems: [],
    pendingInvites: [],
    financialDocs: [],
    financials: null,
    projectFinancials: [],
  };
  const ignore = () => {};
  await loadDashboardData(db, org, org.type, userId, {
    setProjects: (value) => void (snapshot.projects = value),
    setAttentionItems: (value) => void (snapshot.attentionItems = value),
    setPendingInvites: (value) => void (snapshot.pendingInvites = value),
    setFinancialDocs: (value) => void (snapshot.financialDocs = value),
    setFinancials: (value) => void (snapshot.financials = value),
    setProjectFinancials: (value) => void (snapshot.projectFinancials = value),
    setReminders: ignore,
    setRecentDocs: ignore,
    setMaterials: ignore,
    setBilling: ignore,
    setThisMonth: ignore,
  });
  return snapshot;
}

const REPORT_COLUMNS = "id,project_id,crew_org_id,reviewer_org_id,report_date,status,created_at,submitted_at,updated_at";
const ITEM_COLUMNS =
  "id,report_id,project_id,crew_org_id,reviewer_org_id,kind,description,quantity,unit,status,created_at,updated_at,confirmed_at,released_at";

async function allReports(db: Db, projectIds: string[]): Promise<FieldOperationsReport[]> {
  const rows: FieldOperationsReport[] = [];
  for (let start = 0; ; start += 1000) {
    const page = await db.from("field_reports").select(REPORT_COLUMNS).in("project_id", projectIds).order("id").range(start, start + 999);
    if (page.error) throw page.error;
    rows.push(...(page.data as unknown as FieldOperationsReport[]));
    if (page.data.length < 1000) return rows;
  }
}

async function allItems(db: Db, projectIds: string[]): Promise<FieldOperationsItem[]> {
  const rows: FieldOperationsItem[] = [];
  for (let start = 0; ; start += 1000) {
    const page = await db.from("field_report_items").select(ITEM_COLUMNS).in("project_id", projectIds).order("id").range(start, start + 999);
    if (page.error) throw page.error;
    rows.push(...(page.data as unknown as FieldOperationsItem[]));
    if (page.data.length < 1000) return rows;
  }
}

export interface FieldRow {
  projectId: string;
  projectName: string;
  model: FieldOperationsModel;
}

/** Per-project Field Operations for Home, with the release boundary the website's card applies; no price is read. */
export async function fieldOperationsRows(
  db: Db,
  projects: { id: string; name: string }[],
  role: FieldOperationsRole,
  orgIds: string[],
  currentOrgId: string,
  today: string,
): Promise<FieldRow[]> {
  if (projects.length === 0) return [];
  const projectIds = projects.map((project) => project.id).sort();
  const [reports, items, contracts] = await Promise.all([
    allReports(db, projectIds),
    allItems(db, projectIds),
    role === "GC"
      ? Promise.resolve({ data: [] as { project_id: string; to_org_id: string | null }[], error: null })
      : db.from("project_contracts").select("project_id,to_org_id").in("project_id", projectIds).in("from_org_id", orgIds),
  ]);
  if (contracts.error) throw contracts.error;
  const companyIds = [...new Set([...reports, ...items].flatMap((row) => [row.crew_org_id, row.reviewer_org_id]).filter(Boolean))];
  const companies = companyIds.length
    ? await db.from("organizations").select("id,name").in("id", companyIds)
    : { data: [] as { id: string; name: string }[], error: null };
  if (companies.error) throw companies.error;

  const score = (model: FieldOperationsModel) => {
    const group = fieldOperationsGroup(model);
    if (group === "awaiting") return model.todayBlockers.length ? 0 : 1;
    if (group === "reported") return 2;
    return model.reports.length ? 3 : 4;
  };
  return projects
    .map((project) => ({
      projectId: project.id,
      projectName: project.name,
      model: buildFieldOperationsModel({
        reports: reports.filter((row) => row.project_id === project.id),
        items: items.filter((row) => row.project_id === project.id),
        companies: companies.data,
        orgIds,
        currentOrgId,
        role,
        today,
        canAuthor: role !== "GC" && contracts.data.some((row) => row.project_id === project.id && !!row.to_org_id),
      }),
    }))
    .sort((a, b) => score(a.model) - score(b.model) || a.projectName.localeCompare(b.projectName));
}

/** The Field Operations card: the website's counts and, per project, today's status and the one next step. */
export function fieldOperationsCard(rows: FieldRow[], role: FieldOperationsRole, activeProjects: number, site: string) {
  const reportedToday = rows.filter((row) => fieldOperationsReportedToday(row.model)).length;
  return {
    needsAttention: rows.some((row) => fieldOperationsNeedsAttention(row.model)),
    reviews: rows.reduce((count, row) => count + row.model.pendingReviewReports.length, 0),
    reportedToday,
    activeProjects,
    missingToday: activeProjects - reportedToday,
    blockers: rows.reduce((count, row) => count + row.model.todayBlockers.length, 0),
    draftsToSubmit: role === "GC" ? null : rows.filter((row) => row.model.ownDraft).length,
    rows: rows.map(({ projectId, projectName, model }) => {
      const status = fieldOperationsTodayStatus(model);
      const reported = fieldOperationsReportedToday(model);
      const first = model.reports[0];
      const action =
        fieldOperationsGroup(model) === "awaiting"
          ? ("review" as const)
          : model.ownDraft
            ? ("continue_draft" as const)
            : reported
              ? ("view_report" as const)
              : role !== "GC" && model.canAuthor
                ? ("new_report" as const)
                : ("none" as const);
      const tab = action === "view_report" && reported ? `daily-reports?report=${reported.id}` : model.actionTab;
      return {
        projectId,
        projectName,
        company: first ? model.companyNames[first.crew_org_id] || "Reporting company" : "No reports yet",
        status: status.label,
        tone: status.tone,
        blocker: status.blocker,
        pulse: model.pulse.map((day) => ({ date: day.date, status: day.status })),
        action,
        url: `${site}/project/${projectId}/${tab}`,
        reportId: /report=([0-9a-f-]{36})/i.exec(tab)?.[1] ?? null,
      };
    }),
  };
}
