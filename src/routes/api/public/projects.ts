import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { projectMoney, projectNextAction } from "@/lib/api-schemas/home";
import { compareProjects, kindLabel, placeLabel, ProjectList, roleLabel } from "@/lib/api-schemas/projects";
import { toIso } from "@/lib/api-schemas/today";
import { siteUrl } from "@/lib/api-site";
import { currentCompany, dashboardSnapshot } from "@/lib/phone-home.server";

export const Route = createFileRoute("/api/public/projects")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProjects",
        summary: "The projects the signed-in person's companies own or have joined, running jobs first.",
        output: ProjectList,
        handler: async ({ supabase, userId, request }) => {
          const roles = await supabase.from("user_org_roles").select("organization_id").eq("user_id", userId);
          if (roles.error) throw roles.error;
          const orgIds = [...new Set(roles.data.map((row) => row.organization_id))];
          if (orgIds.length === 0) return { projects: [] };

          // The same three ways onto a project as the website's dashboard: owning it, joining it, or the older team list.
          const [owned, joined, team] = await Promise.all([
            supabase.from("projects").select("id").in("organization_id", orgIds).eq("is_practice", false),
            supabase
              .from("project_participants")
              .select("project_id, role")
              .in("organization_id", orgIds)
              .eq("invite_status", "ACCEPTED"),
            supabase.from("project_team").select("project_id").in("org_id", orgIds).eq("status", "Accepted"),
          ]);
          if (owned.error) throw owned.error;
          if (joined.error) throw joined.error;
          if (team.error) throw team.error;

          const roleByProject = new Map<string, string | null>();
          for (const row of joined.data) if (!roleByProject.get(row.project_id)) roleByProject.set(row.project_id, row.role);
          const ids = [
            ...new Set([
              ...owned.data.map((row) => row.id),
              ...joined.data.map((row) => row.project_id),
              ...team.data.map((row) => row.project_id).filter((id): id is string => !!id),
            ]),
          ];
          if (ids.length === 0) return { projects: [] };

          const projects = await supabase
            .from("projects")
            .select("id, name, status, project_type, city, state, updated_at")
            .in("id", ids)
            .eq("is_practice", false)
            .order("id");
          if (projects.error) throw projects.error;

          // The card numbers come from the website's own dashboard calculation for the person's company.
          const { org } = await currentCompany(supabase, userId);
          const role = org && org.type !== "SUPPLIER" ? org.type : null;
          const snapshot = org && role ? await dashboardSnapshot(supabase, org, userId) : null;
          const details = new Map((snapshot?.projects ?? []).map((project) => [project.id, project]));
          const financials = new Map((snapshot?.projectFinancials ?? []).map((detail) => [detail.projectId, detail]));

          const site = siteUrl(request);
          return {
            projects: projects.data
              .map((row) => ({
                id: row.id,
                name: row.name,
                place: placeLabel(row.city, row.state),
                status: row.status,
                kind: kindLabel(row.project_type),
                role: roleLabel(roleByProject.get(row.id)),
                updatedAt: toIso(row.updated_at),
                url: `${site}/project/${row.id}`,
                money: role && details.has(row.id) ? projectMoney(details.get(row.id)!, financials.get(row.id), role) : null,
                nextAction:
                  snapshot && details.has(row.id)
                    ? projectNextAction(row.id, snapshot.financialDocs, snapshot.attentionItems)
                    : null,
              }))
              .sort(compareProjects),
          };
        },
      }),
    ),
  },
});
