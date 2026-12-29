import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPut } from "@/lib/api-route";
import { FieldReportDetail, FieldReportInput, FieldReportTextInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { deleteFieldReportDraft, loadFieldReport, saveFieldReportText } from "@/lib/phone-field-reports.server";

const known = (id: string) => {
  if (!z.uuid().safeParse(id).success) throw apiError(404, "Field Report not found");
};

export const Route = createFileRoute("/api/public/field-reports/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getFieldReport",
        summary: "One Field Report as the signed-in person's companies may read it: their own in full, another company's by its released items.",
        input: FieldReportInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          known(input.id);
          return loadFieldReport(supabase, userId, input.id, siteUrl(request));
        },
      }),
      apiPut({
        name: "saveFieldReportText",
        summary: "Saves the written update on the reporting company's own draft.",
        input: FieldReportTextInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          known(input.id);
          return saveFieldReportText(supabase, userId, input.id, input.text, siteUrl(request));
        },
      }),
      apiDelete({
        name: "deleteFieldReportDraft",
        summary: "Deletes the reporting company's own unsubmitted draft with its items, photos and voice note.",
        input: FieldReportInput,
        output: z.object({ deleted: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          known(input.id);
          return deleteFieldReportDraft(supabase, userId, input.id);
        },
      }),
    ),
  },
});
