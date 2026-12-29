import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { FieldReportDetail, FieldReportInput, FieldReportVoiceNote, FieldReportVoiceNoteInput } from "@/lib/api-schemas/field-reports";
import { siteUrl } from "@/lib/api-site";
import { fieldReportVoiceNoteLink, saveFieldReportVoiceNote } from "@/lib/phone-field-reports.server";

export const Route = createFileRoute("/api/public/field-reports/$id/voice-note")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getFieldReportVoiceNote",
        summary: "A ten-minute link to listen to the report's voice note, for the reporting and reviewing companies only.",
        input: FieldReportInput,
        output: FieldReportVoiceNote,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Field Report not found");
          return fieldReportVoiceNoteLink(supabase, userId, input.id);
        },
      }),
      apiPost({
        name: "saveFieldReportVoiceNote",
        summary: "Saves a recording as the voice note of the reporting company's own draft, replacing an earlier one.",
        input: FieldReportVoiceNoteInput,
        output: FieldReportDetail,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Field Report not found");
          return saveFieldReportVoiceNote(supabase, userId, input, siteUrl(request));
        },
      }),
    ),
  },
});
