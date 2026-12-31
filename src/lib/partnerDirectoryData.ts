import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

type Db = SupabaseClient<Database>;

export interface PartnerOrg {
  org_id: string;
  org_code: string;
  name: string;
  type: string;
  project_count: number;
  most_recent_project: string | null;
  most_recent_date: string | null;
}

export interface PartnerPerson {
  key: string;
  user_id: string | null;
  name: string;
  email: string;
  org_name: string;
  org_type: string;
  role: string;
  project_count: number;
  most_recent_project: string | null;
  most_recent_date: string | null;
}

export const ORG_TYPE_ORDER = ["GC", "TC", "FC", "SUPPLIER"] as const;

/** Section headings of the Partner Directory, by company kind. */
export const PARTNER_GROUP_LABELS: Record<string, { companies: string; people: string }> = {
  GC: { companies: "General Contractors", people: "General Contractors" },
  TC: { companies: "Subcontractors", people: "Subcontractors" },
  FC: { companies: "Crews", people: "Crews" },
  SUPPLIER: { companies: "Suppliers", people: "Suppliers" },
};

const ROLE_TO_ORG_TYPE: Record<string, string> = {
  "General Contractor": "GC",
  Subcontractor: "TC",
  Crew: "FC",
  Supplier: "SUPPLIER",
};

type Recent = { projectIds: Set<string>; mostRecent: { name: string; date: string } | null };

/** Every company and person the caller's company has shared an accepted project with. */
export async function loadPartnerDirectory(db: Db, orgId: string): Promise<{ partners: PartnerOrg[]; people: PartnerPerson[] }> {
  const mine = await db.from("project_team").select("project_id").eq("org_id", orgId).eq("status", "Accepted");
  if (mine.error) throw mine.error;
  if (!mine.data.length) return { partners: [], people: [] };

  const team = await db
    .from("project_team")
    .select("org_id, project_id, user_id, invited_name, invited_email, invited_org_name, role, projects!inner (id, name, updated_at), organizations!inner (id, org_code, name, type)")
    .in("project_id", mine.data.map((row) => row.project_id))
    .neq("org_id", orgId)
    .eq("status", "Accepted");
  if (team.error) throw team.error;

  const orgMap = new Map<string, PartnerOrg>();
  const projectsByOrg = new Map<string, Recent>();
  const peopleMap = new Map<string, PartnerPerson>();
  const projectsByPerson = new Map<string, Recent>();
  const note = (map: Map<string, Recent>, key: string, projectId: string, project: { name: string; updated_at: string }) => {
    const entry = map.get(key) ?? { projectIds: new Set<string>(), mostRecent: null };
    map.set(key, entry);
    entry.projectIds.add(projectId);
    if (!entry.mostRecent || new Date(project.updated_at) > new Date(entry.mostRecent.date)) entry.mostRecent = { name: project.name, date: project.updated_at };
  };

  for (const member of team.data) {
    const org = member.organizations as unknown as { id: string; org_code: string; name: string; type: string } | null;
    const project = member.projects as unknown as { id: string; name: string; updated_at: string } | null;
    if (!org || !project) continue;
    if (!orgMap.has(org.id)) orgMap.set(org.id, { org_id: org.id, org_code: org.org_code, name: org.name, type: org.type, project_count: 0, most_recent_project: null, most_recent_date: null });
    note(projectsByOrg, org.id, member.project_id, project);

    const personKey = member.user_id || member.invited_email || "";
    if (!personKey) continue;
    if (!peopleMap.has(personKey)) {
      peopleMap.set(personKey, {
        key: personKey,
        user_id: member.user_id,
        name: member.invited_name || member.invited_email || "Unknown",
        email: member.invited_email || "",
        org_name: member.invited_org_name || org.name,
        org_type: ROLE_TO_ORG_TYPE[member.role || ""] || org.type,
        role: member.role || "",
        project_count: 0,
        most_recent_project: null,
        most_recent_date: null,
      });
    }
    note(projectsByPerson, personKey, member.project_id, project);
  }

  const finish = <T extends { project_count: number; most_recent_project: string | null; most_recent_date: string | null }>(rows: Map<string, T>, recent: Map<string, Recent>) => {
    recent.forEach((data, key) => {
      const row = rows.get(key);
      if (!row) return;
      row.project_count = data.projectIds.size;
      row.most_recent_project = data.mostRecent?.name ?? null;
      row.most_recent_date = data.mostRecent?.date ?? null;
    });
    return [...rows.values()];
  };
  return { partners: finish(orgMap, projectsByOrg), people: finish(peopleMap, projectsByPerson) };
}

/** Most recently worked with first; rows without a date go by how many projects were shared. */
export function byRecentWork<T extends { most_recent_date: string | null; project_count: number }>(a: T, b: T): number {
  if (a.most_recent_date && b.most_recent_date) return new Date(b.most_recent_date).getTime() - new Date(a.most_recent_date).getTime();
  if (a.most_recent_date) return -1;
  if (b.most_recent_date) return 1;
  return b.project_count - a.project_count;
}
