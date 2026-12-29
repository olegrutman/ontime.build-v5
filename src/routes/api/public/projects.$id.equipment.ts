import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { AddEquipmentCostInput, ProjectEquipment } from "@/lib/api-schemas/project-money";
import { siteUrl } from "@/lib/api-site";
import { addEquipmentCost, loadProjectEquipment } from "@/lib/phone-project-money.server";

// The phone's own calendar day decides what is "on rent" today.
const Today = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const Route = createFileRoute("/api/public/projects/$id/equipment")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProjectEquipment",
        summary: "The equipment costs the caller's company logged on a project; no other company sees them.",
        input: z.object({ id: z.uuid(), today: Today }),
        output: ProjectEquipment,
        handler: ({ input, supabase, userId, request }) => loadProjectEquipment(supabase, userId, input.id, input.today, siteUrl(request)),
      }),
      apiPost({
        name: "addEquipmentCost",
        summary: "Logs one equipment rental cost for the caller's company, with an optional photo of the invoice.",
        input: AddEquipmentCostInput.extend({ today: Today }),
        output: ProjectEquipment,
        handler: ({ input, supabase, userId, request }) => addEquipmentCost(supabase, userId, input, input.today, siteUrl(request)),
      }),
    ),
  },
});
