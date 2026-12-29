import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { InvoiceBuilder, InvoiceBuilderInput, InvoicePreview, InvoiceSelectionInput } from "@/lib/api-schemas/invoice-create";
import { loadInvoiceBuilder, previewInvoice } from "@/lib/phone-invoice-create.server";

export const Route = createFileRoute("/api/public/projects/$id/invoice-builder")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getInvoiceBuilder",
        summary: "The orders the signed-in person's company may bill on a project, how each is billed, and the agreements to bill on; with edit, the draft being rebuilt.",
        input: InvoiceBuilderInput,
        output: InvoiceBuilder,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          if (input.edit !== undefined && !z.uuid().safeParse(input.edit).success) throw apiError(404, "Invoice not found");
          return loadInvoiceBuilder(supabase, userId, input.id, input.edit);
        },
      }),
      apiPost({
        name: "previewInvoice",
        summary: "The lines and subtotal an invoice would carry for the ticked orders and items, worked out with the website's rules.",
        input: InvoiceSelectionInput,
        output: InvoicePreview,
        handler: async ({ input, supabase, userId }) => previewInvoice(supabase, userId, input),
      }),
    ),
  },
});
