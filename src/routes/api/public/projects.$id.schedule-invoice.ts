import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { SavedInvoice } from "@/lib/api-schemas/invoice-create";
import { SaveScheduleInvoiceInput, ScheduleInvoiceBuilder, ScheduleInvoiceBuilderInput } from "@/lib/api-schemas/sov";
import { refreshBilling } from "@/lib/phone-invoices.server";
import { refusal } from "@/lib/phone-orders.server";
import { loadScheduleBuilder, saveScheduleInvoice } from "@/lib/phone-sov.server";

export const Route = createFileRoute("/api/public/projects/$id/schedule-invoice")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getScheduleInvoiceBuilder",
        summary: "What the signed-in person's company can bill on a fixed-price project: each agreement's Schedule of Values, each approved change order, and several change orders at once; with edit, the invoice being revised.",
        input: ScheduleInvoiceBuilderInput,
        output: ScheduleInvoiceBuilder,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          if (input.edit !== undefined && !z.uuid().safeParse(input.edit).success) throw apiError(404, "Invoice not found");
          return loadScheduleBuilder(supabase, userId, input.id, input.edit);
        },
      }),
      apiPost({
        name: "saveScheduleInvoice",
        summary: "Saves a draft invoice billed against a Schedule of Values or one change order, or rewrites and resends the invoice named in edit; the server works out every amount.",
        input: SaveScheduleInvoiceInput,
        output: SavedInvoice,
        handler: async ({ input, supabase, userId }) => {
          let saved;
          try {
            saved = await saveScheduleInvoice(supabase, userId, input);
          } catch (error) {
            throw refusal(error as { code?: string; message?: string });
          }
          await refreshBilling(supabase, input.id);
          return saved;
        },
      }),
    ),
  },
});
