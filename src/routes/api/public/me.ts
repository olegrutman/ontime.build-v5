import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { siteUrl } from "@/lib/api-site";

// Company kinds in the words people see; codes never leave the server.
const KIND_LABELS: Record<string, string> = {
  GC: "General Contractor",
  TC: "Subcontractor",
  FC: "Crew",
  SUPPLIER: "Supplier",
};

const Me = z.object({
  fullName: z.string().nullable(),
  email: z.string(),
  companies: z.array(z.object({ id: z.uuid(), name: z.string(), kind: z.string(), isAdmin: z.boolean() })),
  // Website pages the phone's More menu opens until it has its own screens for them.
  links: z.object({ reports: z.string(), reminders: z.string(), team: z.string(), partners: z.string() }).optional(),
});

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        output: Me,
        handler: async ({ supabase, userId, request }) => {
          const [profile, roles] = await Promise.all([
            supabase.from("profiles").select("full_name, email").eq("user_id", userId).maybeSingle(),
            supabase
              .from("user_org_roles")
              .select("is_admin, organization:organizations(id, name, type)")
              .eq("user_id", userId)
              .order("created_at", { ascending: true }),
          ]);
          if (profile.error) throw profile.error;
          if (roles.error) throw roles.error;
          const site = siteUrl(request);
          return {
            links: {
              reports: `${site}/reports`,
              reminders: `${site}/reminders`,
              team: `${site}/org/team`,
              partners: `${site}/partners`,
            },
            fullName: profile.data?.full_name ?? null,
            email: profile.data?.email ?? "",
            companies: roles.data.flatMap((row) =>
              row.organization
                ? [
                    {
                      id: row.organization.id,
                      name: row.organization.name,
                      kind: KIND_LABELS[row.organization.type] ?? "Company",
                      isAdmin: row.is_admin,
                    },
                  ]
                : [],
            ),
          };
        },
      }),
    ),
  },
});
