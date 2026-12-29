import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { InvoiceDetail, InvoiceIdInput } from "@/lib/api-schemas/invoices";
import { deleteDraftInvoiceWith } from "@/lib/invoiceStatusChange";
import { loadInvoice, refreshBilling } from "@/lib/phone-invoices.server";
import { refusal } from "@/lib/phone-orders.server";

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
      apiDelete({
        name: "deleteInvoice",
        summary: "Deletes the company's own draft invoice with its lines; anything already sent is voided instead.",
        input: InvoiceIdInput,
        output: z.object({ deleted: z.boolean() }),
        handler: async ({ input, supabase, userId, request }) => {
          const invoice = await loadInvoice(supabase, userId, request, input.id);
          if (!invoice.detail.actions.canDelete) throw apiError(409, "Only your company's own draft can be deleted.");
          try {
            await deleteDraftInvoiceWith(supabase, input.id, invoice.detail.status);
          } catch (error) {
            const known = refusal(error as { code?: string; message?: string });
            throw known === error && error instanceof Error && !("code" in error) ? apiError(409, error.message) : known;
          }
          await refreshBilling(supabase, invoice.projectId);
          return { deleted: true };
        },
      }),
    ),
  },
});
