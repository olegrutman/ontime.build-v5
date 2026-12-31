import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { ALLOWED_ROLES_BY_ORG_TYPE, ROLE_LABELS, getEffectivePermissions, getJobTitlesForOrgType, type AppRole, type MemberPermissions, type OrgType } from "@/types/organization";

import { apiError } from "./api-route";
import type { CompanyTeam, Partners } from "./api-schemas/company";
import { PERMISSION_LABELS, TEAM_PERMISSION_KEYS, assignedProjectsLine, memberSwitches } from "./orgTeamView";
import { ORG_TYPE_ORDER, PARTNER_GROUP_LABELS, byRecentWork, loadPartnerDirectory } from "./partnerDirectoryData";

type Db = SupabaseClient<Database>;

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Denver" });

/** The person's company (their oldest membership, as on the website) and what they may do in it. */
export async function myCompany(db: Db, userId: string) {
  const roles = await db
    .from("user_org_roles")
    .select("id, role, is_admin, organization:organizations(id, name, type, created_by, allow_join_requests)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1);
  if (roles.error) throw roles.error;
  const mine = roles.data[0];
  if (!mine?.organization) return null;
  const saved = await db.from("member_permissions").select("*").eq("user_org_role_id", mine.id).maybeSingle();
  if (saved.error) throw saved.error;
  const rights = getEffectivePermissions(mine.role as AppRole, (saved.data as unknown as MemberPermissions | null) ?? null, mine.is_admin);
  return { roleId: mine.id, org: mine.organization, isAdmin: mine.is_admin, canManage: rights.canManageOrg };
}

/** The website's My Team page as one answer. */
export async function loadCompanyTeam(db: Db, userId: string): Promise<z.input<typeof CompanyTeam>> {
  const company = await myCompany(db, userId);
  if (!company) return { company: null, canManage: false, isAdmin: false, allowJoinRequests: false, joinRequests: [], members: [], invites: [], roles: [], jobTitles: [], projects: [] };
  const orgId = company.org.id;
  const orgType = company.org.type as OrgType;
  const [members, invites, permissions, requests, projects] = await Promise.all([
    db.from("user_org_roles").select("id, user_id, role, is_admin, project_scope, created_at").eq("organization_id", orgId).order("created_at", { ascending: true }),
    db.from("org_invitations").select("id, email, role, created_at").eq("organization_id", orgId).eq("status", "pending").order("created_at", { ascending: false }),
    db.from("member_permissions").select("*"),
    db.from("org_join_requests").select("id, user_id, created_at, job_title").eq("organization_id", orgId).eq("status", "pending").order("created_at", { ascending: false }),
    db.from("projects").select("id, name").neq("status", "archived").order("name"),
  ]);
  for (const read of [members, invites, permissions, requests, projects]) if (read.error) throw read.error;
  const memberRows = members.data ?? [];
  const projectRows = projects.data ?? [];
  const peopleIds = [...new Set([...memberRows.map((row) => row.user_id), ...(requests.data ?? []).map((row) => row.user_id)])];
  const [profiles, assignments] = await Promise.all([
    peopleIds.length ? db.from("profiles").select("user_id, full_name, email, job_title").in("user_id", peopleIds) : { data: [], error: null },
    projectRows.length ? db.from("project_members").select("project_id, user_id, status").in("project_id", projectRows.map((row) => row.id)) : { data: [], error: null },
  ]);
  if (profiles.error) throw profiles.error;
  if (assignments.error) throw assignments.error;
  const profile = new Map((profiles.data ?? []).map((row) => [row.user_id, row]));
  const saved = new Map(((permissions.data ?? []) as unknown as MemberPermissions[]).map((row) => [row.user_org_role_id, row]));
  const active = (assignments.data ?? []).filter((row) => row.status === "active");
  const assigned = new Map<string, Set<string>>();
  for (const row of active) assigned.set(row.user_id, (assigned.get(row.user_id) ?? new Set<string>()).add(row.project_id));
  const allowedRoles = ALLOWED_ROLES_BY_ORG_TYPE[orgType] ?? [];

  return {
    company: { id: orgId, name: company.org.name },
    canManage: company.canManage,
    isAdmin: company.isAdmin,
    allowJoinRequests: company.org.allow_join_requests,
    joinRequests: (requests.data ?? []).map((row) => {
      const who = profile.get(row.user_id);
      return { id: row.id, name: who?.full_name || "Unknown User", detail: [who?.email, row.job_title, `Requested ${day.format(new Date(row.created_at))}`].filter(Boolean).join(" · ") };
    }),
    members: memberRows.map((row) => {
      const who = profile.get(row.user_id);
      const isOwner = !!company.org.created_by && row.user_id === company.org.created_by;
      const isSelf = row.user_id === userId;
      const scope = row.project_scope === "assigned" ? ("assigned" as const) : ("org" as const);
      const ids = assigned.get(row.user_id) ?? new Set<string>();
      const seesEverything = isOwner || row.is_admin;
      const switches = memberSwitches(row.role, saved.get(row.id) ?? null);
      return {
        id: row.id,
        userId: row.user_id,
        name: who?.full_name || "Unknown",
        email: who?.email ?? "",
        jobTitle: who?.job_title ?? null,
        role: row.role,
        roleLabel: ROLE_LABELS[row.role as AppRole] ?? "Team member",
        mark: isOwner ? "Owner" : row.is_admin ? "Admin" : null,
        isSelf,
        seesEverything,
        scope,
        projectsLine: !seesEverything && scope === "assigned" ? assignedProjectsLine(projectRows.filter((project) => ids.has(project.id)).map((project) => project.name)) : null,
        assignedProjectIds: projectRows.filter((project) => ids.has(project.id)).map((project) => project.id),
        permissions: TEAM_PERMISSION_KEYS.map((key) => ({ key, label: PERMISSION_LABELS[key].label, description: PERMISSION_LABELS[key].description, value: switches[key] })),
        canEdit: company.isAdmin && !isSelf,
        canChangeRole: !isSelf && allowedRoles.length > 1 && company.canManage,
      };
    }),
    invites: (invites.data ?? []).map((row) => ({ id: row.id, email: row.email, detail: `${ROLE_LABELS[row.role as AppRole] ?? "Team member"} · Sent ${day.format(new Date(row.created_at))}` })),
    roles: allowedRoles.map((value) => ({ value, label: ROLE_LABELS[value] })),
    jobTitles: getJobTitlesForOrgType(orgType),
    projects: projectRows.map((project) => ({ id: project.id, name: project.name, people: active.filter((row) => row.project_id === project.id).length })),
  };
}

/** The caller's company, or a refusal when they have none or may not manage its team. */
export async function managedCompany(db: Db, userId: string, need: "manage" | "admin") {
  const company = await myCompany(db, userId);
  if (!company) throw apiError(404, "You aren't part of a company yet.");
  if (need === "admin" ? !company.isAdmin : !company.canManage) throw apiError(403, need === "admin" ? "Only a company admin can change this." : "Your account isn't allowed to manage the team.");
  return company;
}

/** A membership of the caller's own company, never another company's. */
export async function companyMember(db: Db, orgId: string, roleId: string) {
  const member = await db.from("user_org_roles").select("id, user_id, role, is_admin").eq("id", roleId).eq("organization_id", orgId).maybeSingle();
  if (member.error) throw member.error;
  if (!member.data) throw apiError(404, "Team member not found");
  return member.data;
}

/** The website's Partner Directory: every company and person worked with, grouped by kind. */
export async function loadPartners(db: Db, userId: string): Promise<z.input<typeof Partners>> {
  const company = await myCompany(db, userId);
  if (!company) return { companies: [], people: [] };
  const { partners, people } = await loadPartnerDirectory(db, company.org.id);
  const count = (n: number) => `${n} project${n !== 1 ? "s" : ""}`;
  return {
    companies: ORG_TYPE_ORDER.map((type) => ({
      label: PARTNER_GROUP_LABELS[type]?.companies ?? "Companies",
      rows: partners.filter((row) => row.type === type).sort(byRecentWork).map((row) => ({
        key: row.org_id,
        name: row.name,
        tag: row.org_code || null,
        detail: null,
        last: row.most_recent_project ? `Last: ${row.most_recent_project}` : null,
        projects: count(row.project_count),
        search: [row.name, row.org_code, row.most_recent_project].filter(Boolean).join(" ").toLowerCase(),
      })),
    })).filter((group) => group.rows.length > 0),
    people: ORG_TYPE_ORDER.map((type) => ({
      label: PARTNER_GROUP_LABELS[type]?.people ?? "People",
      rows: people.filter((row) => row.org_type === type).sort(byRecentWork).map((row) => ({
        key: row.key,
        name: row.name,
        tag: null,
        detail: [row.org_name, row.email].filter(Boolean).join(" · ") || null,
        last: row.most_recent_project ? `Last: ${row.most_recent_project}` : null,
        projects: count(row.project_count),
        search: [row.name, row.email, row.org_name, row.most_recent_project].filter(Boolean).join(" ").toLowerCase(),
      })),
    })).filter((group) => group.rows.length > 0),
  };
}
