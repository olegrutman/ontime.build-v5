import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiHandlers, apiPatch, apiPost } from "@/lib/api-route";
import { FieldItemDecisionInput, FieldMaterialUpdateInput, FieldReportDetail, FieldReportInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { decideFieldReportItem, removeFieldReportItem, updateFieldReportMaterial } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-report-items/$id")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "decideFieldReportItem",
        summary: "The reviewing company releases one item to the project or holds it back with a reason, through the website's own decision.",
        input: FieldItemDecisionInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Item not found");
          return decideFieldReportItem(supabase, userId, input, siteUrl(request));
        },
      }),
      apiPatch({
        name: "updateFieldReportMaterial",
        summary: "Changes the quantity, note and place of an exact material request on the reporting company's own draft.",
        input: FieldMaterialUpdateInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Item not found");
          return updateFieldReportMaterial(supabase, userId, input, siteUrl(request));
        },
      }),
      apiDelete({
        name: "removeFieldReportItem",
        summary: "Removes one item from the reporting company's own draft.",
        input: FieldReportInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Item not found");
          return removeFieldReportItem(supabase, userId, input.id, siteUrl(request));
        },
      }),
    ),
  },
});
