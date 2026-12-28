import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { activeProjectCount, Home, portfolioOverview, statusCounts } from "@/lib/api-schemas/home";
import { roleLabel } from "@/lib/api-schemas/projects";
import { siteUrl } from "@/lib/api-site";
import { currentCompany, dashboardSnapshot, fieldOperationsCard, fieldOperationsRows } from "@/lib/phone-home.server";

export const Route = createFileRoute("/api/public/home")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getHome",
        summary: "The Home dashboard for the signed-in person's company: counts, portfolio health and Field Operations.",
        // The phone's own calendar day, because "today" on a jobsite is the person's day, not the server's.
        input: z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
        output: Home,
        handler: async ({ input, supabase, userId, request }) => {
          const [{ org, orgIds }, profile] = await Promise.all([
            currentCompany(supabase, userId),
            supabase.from("profiles").select("first_name").eq("user_id", userId).maybeSingle(),
          ]);
          if (profile.error) throw profile.error;
          const firstName = profile.data?.first_name?.trim() || null;
          if (!org) {
            return { firstName, company: null, counts: { active: 0, setup: 0, onHold: 0, attention: 0 }, overview: null, fieldOperations: null };
          }

          const snapshot = await dashboardSnapshot(supabase, org, userId);
          const running = snapshot.projects.filter((project) => !["archived", "completed"].includes(project.status));
          const role = org.type === "SUPPLIER" ? null : org.type;
          const fieldRows = role ? await fieldOperationsRows(supabase, running, role, orgIds, org.id, input.today) : [];

          return {
            firstName,
            company: { name: org.name, kind: roleLabel(org.type) ?? "Company" },
            counts: {
              ...statusCounts(snapshot.projects),
              attention: snapshot.attentionItems.length + snapshot.pendingInvites.length,
            },
            overview:
              role && snapshot.financials
                ? portfolioOverview(snapshot.financials, role, activeProjectCount(snapshot.projects, role))
                : null,
            fieldOperations: role && running.length > 0 ? fieldOperationsCard(fieldRows, role, running.length, siteUrl(request)) : null,
          };
        },
      }),
    ),
  },
});
