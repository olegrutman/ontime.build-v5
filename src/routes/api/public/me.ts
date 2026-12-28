import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";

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
});

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        output: Me,
        handler: async ({ supabase, userId }) => {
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
          return {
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
