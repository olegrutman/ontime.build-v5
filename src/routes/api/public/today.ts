import { createFileRoute } from "@tanstack/react-router";
import type { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { siteUrl } from "@/lib/api-site";
import { orderNeedsReview, Today, toIso, type TodayItem } from "@/lib/api-schemas/today";

type Item = z.input<typeof TodayItem>;

// Each list is what is waiting right now, newest first; more than this is a backlog to work through on the website.
const LIMIT = 100;

export const Route = createFileRoute("/api/public/today")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getToday",
        summary: "What is waiting on the signed-in person's companies across their projects.",
        output: Today,
        handler: async ({ supabase, userId, request }) => {
          const roles = await supabase.from("user_org_roles").select("organization_id").eq("user_id", userId);
          if (roles.error) throw roles.error;
          const orgIds = [...new Set(roles.data.map((row) => row.organization_id))];
          if (orgIds.length === 0) return { items: [] };

          const [invoices, orders, reviewItems, invites] = await Promise.all([
            supabase
              .from("invoices")
              .select("id, invoice_number, total_amount, submitted_at, project_id, project_contracts!inner(to_org_id, from_org_id)")
              .eq("status", "SUBMITTED")
              .in("project_contracts.to_org_id", orgIds)
              .order("submitted_at", { ascending: false })
              .order("id")
              .limit(LIMIT),
            supabase
              .from("change_orders")
              .select("id, co_number, title, document_type, project_id, org_id, assigned_to_org_id, originating_org_id, submitted_at")
              .eq("status", "submitted")
              .in("assigned_to_org_id", orgIds)
              .order("submitted_at", { ascending: false })
              .order("id")
              .limit(LIMIT),
            supabase
              .from("field_report_items")
              .select("report_id, project_id, crew_org_id, confirmed_at")
              .eq("status", "crew_confirmed")
              .in("reviewer_org_id", orgIds)
              .order("confirmed_at", { ascending: false })
              .order("id")
              .limit(500),
            supabase
              .from("project_participants")
              .select("id, project_id, invited_at")
              .eq("invite_status", "INVITED")
              .in("organization_id", orgIds)
              .order("invited_at", { ascending: false })
              .order("id")
              .limit(LIMIT),
          ]);
          if (invoices.error) throw invoices.error;
          if (orders.error) throw orders.error;
          if (reviewItems.error) throw reviewItems.error;
          if (invites.error) throw invites.error;

          const ordersToReview = orders.data.filter((order) => orderNeedsReview(order, orgIds));

          // One row per report, with how many of its items are still waiting.
          const reports = new Map<string, { projectId: string; crewOrgId: string; since: string | null; count: number }>();
          for (const item of reviewItems.data) {
            const seen = reports.get(item.report_id);
            if (seen) seen.count += 1;
            else reports.set(item.report_id, { projectId: item.project_id, crewOrgId: item.crew_org_id, since: item.confirmed_at, count: 1 });
          }

          const projectIds = [
            ...new Set([
              ...invoices.data.map((row) => row.project_id),
              ...ordersToReview.map((row) => row.project_id),
              ...[...reports.values()].map((row) => row.projectId),
              ...invites.data.map((row) => row.project_id),
            ]),
          ];
          const companyIds = [
            ...new Set([
              ...invoices.data.map((row) => row.project_contracts.from_org_id),
              ...ordersToReview.map((row) => row.org_id),
              ...[...reports.values()].map((row) => row.crewOrgId),
            ].filter((id): id is string => !!id)),
          ];
          const [projects, companies] = await Promise.all([
            projectIds.length
              ? supabase.from("projects").select("id, name, is_practice").in("id", projectIds)
              : Promise.resolve({ data: [], error: null }),
            companyIds.length
              ? supabase.from("organizations").select("id, name").in("id", companyIds)
              : Promise.resolve({ data: [], error: null }),
          ]);
          if (projects.error) throw projects.error;
          if (companies.error) throw companies.error;
          const projectById = new Map(projects.data.map((row) => [row.id, row]));
          const companyName = new Map(companies.data.map((row) => [row.id, row.name]));

          const site = siteUrl(request);
          const items: Item[] = [];
          // Practice projects hold sample records only, so nothing in them is really waiting.
          const real = (projectId: string) => projectById.get(projectId)?.is_practice !== true;
          const projectName = (projectId: string) => projectById.get(projectId)?.name ?? "Project";

          for (const row of invoices.data) {
            if (!real(row.project_id)) continue;
            items.push({
              id: row.id,
              kind: "invoice",
              title: `Invoice ${row.invoice_number}`,
              projectId: row.project_id,
              projectName: projectName(row.project_id),
              fromCompany: companyName.get(row.project_contracts.from_org_id ?? "") ?? null,
              amount: row.total_amount,
              since: toIso(row.submitted_at),
              url: `${site}/project/${row.project_id}/invoices?invoice=${row.id}`,
            });
          }
          for (const row of ordersToReview) {
            if (!real(row.project_id)) continue;
            items.push({
              id: row.id,
              kind: "order",
              title: row.co_number || row.title || (row.document_type === "WO" ? "Work order" : "Change order"),
              projectId: row.project_id,
              projectName: projectName(row.project_id),
              fromCompany: companyName.get(row.org_id) ?? null,
              amount: null,
              since: toIso(row.submitted_at),
              url: `${site}/project/${row.project_id}/change-orders/${row.id}`,
            });
          }
          for (const [reportId, row] of reports) {
            if (!real(row.projectId)) continue;
            items.push({
              id: reportId,
              kind: "field_report",
              title: row.count === 1 ? "Field Report (1 item)" : `Field Report (${row.count} items)`,
              projectId: row.projectId,
              projectName: projectName(row.projectId),
              fromCompany: companyName.get(row.crewOrgId) ?? null,
              amount: null,
              since: toIso(row.since),
              url: `${site}/project/${row.projectId}/daily-reports?report=${reportId}`,
            });
          }
          for (const row of invites.data) {
            if (!real(row.project_id)) continue;
            items.push({
              id: row.id,
              kind: "invite",
              title: "Project invitation",
              projectId: row.project_id,
              projectName: projectName(row.project_id),
              fromCompany: null,
              amount: null,
              since: toIso(row.invited_at),
              url: `${site}/dashboard`,
            });
          }
          return { items };
        },
      }),
    ),
  },
});
