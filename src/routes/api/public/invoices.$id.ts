import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { InvoiceDetail } from "@/lib/api-schemas/invoices";
import { loadInvoice } from "@/lib/phone-invoices.server";

export const Route = createFileRoute("/api/public/invoices/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getInvoice",
        summary: "One invoice the signed-in person may see, with its lines, payment history and what they may do with it.",
        input: z.object({ id: z.string() }),
        output: InvoiceDetail,
        handler: async ({ input, supabase, userId, request }) => {
          // An old or mistyped link is a missing invoice, not a server fault.
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Invoice not found");
          return (await loadInvoice(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
