import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { compareProjects, kindLabel, placeLabel, ProjectList, roleLabel } from "@/lib/api-schemas/projects";
import { toIso } from "@/lib/api-schemas/today";
import { siteUrl } from "@/lib/api-site";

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
              }))
              .sort(compareProjects),
          };
        },
      }),
    ),
  },
});
