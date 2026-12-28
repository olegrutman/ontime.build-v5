import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { kindLabel, placeLabel, ProjectDetail, roleLabel, streetLabel } from "@/lib/api-schemas/projects";
import { toIso } from "@/lib/api-schemas/today";
import { siteUrl } from "@/lib/api-site";

export const Route = createFileRoute("/api/public/projects/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProject",
        summary: "One project the signed-in person may see, with the companies that have joined it.",
        input: z.object({ id: z.string() }),
        output: ProjectDetail,
        handler: async ({ input, supabase, userId, request }) => {
          // An old or mistyped link is a missing project, not a server fault.
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");

          const [project, roles, participants] = await Promise.all([
            supabase
              .from("projects")
              .select("id, name, status, project_type, city, state, address, updated_at")
              .eq("id", input.id)
              .maybeSingle(),
            supabase.from("user_org_roles").select("organization_id").eq("user_id", userId),
            supabase
              .from("project_participants")
              .select("organization_id, role, invited_at")
              .eq("project_id", input.id)
              .eq("invite_status", "ACCEPTED")
              .order("invited_at", { ascending: true })
              .order("id"),
          ]);
          if (project.error) throw project.error;
          if (roles.error) throw roles.error;
          if (participants.error) throw participants.error;
          if (!project.data) throw apiError(404, "Project not found");

          const mine = new Set(roles.data.map((row) => row.organization_id));
          const companyIds = [...new Set(participants.data.map((row) => row.organization_id))];
          const companies = companyIds.length
            ? await supabase.from("organizations").select("id, name").in("id", companyIds)
            : { data: [], error: null };
          if (companies.error) throw companies.error;
          const nameById = new Map(companies.data.map((row) => [row.id, row.name]));

          const seen = new Set<string>();
          const joined = participants.data.flatMap((row) => {
            const name = nameById.get(row.organization_id);
            // A company the caller may not read stays off the list rather than showing as a blank row.
            if (!name || seen.has(row.organization_id)) return [];
            seen.add(row.organization_id);
            return [{ id: row.organization_id, name, role: roleLabel(row.role), isMine: mine.has(row.organization_id) }];
          });

          const row = project.data;
          return {
            id: row.id,
            name: row.name,
            place: placeLabel(row.city, row.state),
            status: row.status,
            kind: kindLabel(row.project_type),
            role: joined.find((company) => company.isMine)?.role ?? null,
            updatedAt: toIso(row.updated_at),
            url: `${siteUrl(request)}/project/${row.id}`,
            street: streetLabel(row.address),
            companies: joined,
          };
        },
      }),
    ),
  },
});
