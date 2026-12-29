import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { VoidInvoiceInput } from "@/lib/api-schemas/invoice-create";
import { InvoiceDetail } from "@/lib/api-schemas/invoices";
import { invoiceVoidFields } from "@/lib/invoiceStatusChange";
import { loadInvoice, senderStatusChange } from "@/lib/phone-invoices.server";

export const Route = createFileRoute("/api/public/invoices/$id/void")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "voidInvoice",
        summary: "Voids the company's own returned invoice with a reason, keeping it in the history.",
        input: VoidInvoiceInput,
        output: InvoiceDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const invoice = await loadInvoice(supabase, userId, request, input.id);
          if (!invoice.detail.actions.canVoid) throw apiError(409, "Only an invoice that was returned to your company can be voided.");
          await senderStatusChange(supabase, userId, invoice, { status: "VOIDED", from: "REJECTED", fields: invoiceVoidFields(userId, input.reason) });
          return (await loadInvoice(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
