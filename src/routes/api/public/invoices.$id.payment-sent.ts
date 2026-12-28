import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { InvoiceDetail, InvoicePaymentInput } from "@/lib/api-schemas/invoices";
import { loadInvoice, refreshBilling } from "@/lib/phone-invoices.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/invoices/$id/payment-sent")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "recordInvoicePaymentSent",
        summary: "The paying company records that it sent payment; the invoice stays unpaid until the issuer confirms.",
        input: InvoicePaymentInput,
        output: InvoiceDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const invoice = await loadInvoice(supabase, userId, request, input.id);
          if (!invoice.detail.actions.canRecordSent) throw apiError(409, "A payment sent can't be recorded on this invoice right now.");
          const saved = await supabase.rpc("record_invoice_payment_sent", {
            _invoice_id: input.id,
            _sent_on: input.date,
            ...(input.method ? { _method: input.method } : {}),
            ...(input.reference ? { _reference: input.reference } : {}),
            ...(input.note ? { _note: input.note } : {}),
          });
          if (saved.error) throw refusal(saved.error);
          await refreshBilling(supabase, invoice.projectId);
          return (await loadInvoice(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
