import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiGet, apiHandlers } from "@/lib/api-route";
import { EquipmentCostInput, EquipmentDocument, ProjectEquipment } from "@/lib/api-schemas/project-money";
import { siteUrl } from "@/lib/api-site";
import { equipmentDocumentLink, removeEquipmentCost } from "@/lib/phone-project-money.server";

export const Route = createFileRoute("/api/public/equipment-costs/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getEquipmentCostDocument",
        summary: "A one-minute link to the invoice attached to one of the caller's company's equipment costs.",
        input: EquipmentCostInput,
        output: EquipmentDocument,
        handler: ({ input, supabase, userId }) => equipmentDocumentLink(supabase, userId, input.id),
      }),
      apiDelete({
        name: "removeEquipmentCost",
        summary: "Removes one of the caller's company's equipment costs and its attached invoice.",
        input: EquipmentCostInput.extend({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
        output: ProjectEquipment,
        handler: ({ input, supabase, userId, request }) => removeEquipmentCost(supabase, userId, input.id, input.today, siteUrl(request)),
      }),
    ),
  },
});
