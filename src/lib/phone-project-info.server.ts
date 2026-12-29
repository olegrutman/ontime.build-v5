import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import { type ProjectInfo, projectInfoView, type ProjectTeam, projectTeamView } from "./api-schemas/project-info";
import { myCompanies } from "./phone-project.server";

type Db = SupabaseClient<Database>;

/** Project Info for the signed-in person's company: shared details, building, its own agreements and the team. */
export async function loadProjectInfo(db: Db, userId: string, projectId: string, site: string): Promise<z.input<typeof ProjectInfo>> {
  const { orgs } = await myCompanies(db, userId);
  // The website draws this page for the person's first company.
  const current = orgs[0];
  const [project, scope, contracts, team] = await Promise.all([
    db
      .from("projects")
      .select(
        "id, created_by, name, status, contract_mode, project_type, build_type, start_date, address, city, state, zip, description, setup_completion_required, sales_tax_rate, tax_jurisdiction_label, labor_taxable, retainage_percent, retainage_release_trigger, mobilization_enabled, tc_markup_visibility, owner_approval_threshold, owner_approval_email, architect_approval_required, architect_approval_email, require_photos_on_submit",
      )
      .eq("id", projectId)
      .maybeSingle(),
    db.from("project_scope_details").select("*").eq("project_id", projectId).maybeSingle(),
    current
      ? db
          .from("project_contracts")
          .select("id, from_org_id, to_org_id, from_role, to_role, contract_sum, retainage_percent, created_by_user_id, status, trade")
          .eq("project_id", projectId)
          .or(`from_org_id.eq.${current.id},to_org_id.eq.${current.id}`)
          .order("created_at")
          .order("id")
      : Promise.resolve({ data: [], error: null }),
    db.from("project_team").select("id, role, invited_org_name, status").eq("project_id", projectId).order("created_at").order("id"),
  ]);
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  if (scope.error) throw scope.error;
  if (contracts.error) throw contracts.error;
  if (team.error) throw team.error;

  const companyIds = [...new Set(contracts.data.flatMap((row) => [row.from_org_id, row.to_org_id]).filter((id): id is string => !!id))];
  const companies = companyIds.length ? await db.from("organizations").select("id, name").in("id", companyIds) : { data: [], error: null };
  if (companies.error) throw companies.error;
  const named = (id: string | null) => ({ name: companies.data.find((row) => row.id === id)?.name ?? null });

  return {
    project: { id: project.data.id, name: project.data.name || "Project" },
    ...projectInfoView({
      project: project.data,
      scope: scope.data,
      contracts: contracts.data.map((row) => ({ ...row, from_org: named(row.from_org_id), to_org: named(row.to_org_id) })),
      team: team.data,
      orgId: current?.id,
      orgType: current?.type,
      userId,
    }),
    url: `${site}/project/${projectId}/setup`,
  };
}

/** The project's Team card: every company invited or joined, who carries materials, and the designated supplier. */
export async function loadProjectTeam(db: Db, userId: string, projectId: string, site: string): Promise<z.input<typeof ProjectTeam>> {
  const [project, { orgs }, team, contract, supplier] = await Promise.all([
    db.from("projects").select("id, name").eq("id", projectId).maybeSingle(),
    myCompanies(db, userId),
    db.from("project_team").select("id, role, invited_org_name, status").eq("project_id", projectId).order("created_at").order("id"),
    db.from("project_contracts").select("material_responsibility").eq("project_id", projectId).not("material_responsibility", "is", null).limit(1),
    db.from("project_designated_suppliers").select("invited_name").eq("project_id", projectId).neq("status", "removed").limit(1),
  ]);
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  if (team.error) throw team.error;
  if (contract.error) throw contract.error;
  if (supplier.error) throw supplier.error;
  return {
    project: { id: project.data.id, name: project.data.name },
    ...projectTeamView(team.data, contract.data[0]?.material_responsibility ?? null, supplier.data[0]?.invited_name ?? null, orgs[0]?.type),
    url: `${site}/project/${projectId}/team`,
  };
}
