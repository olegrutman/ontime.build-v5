import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { InvoiceDetail, InvoicePaymentInput } from "@/lib/api-schemas/invoices";
import { loadInvoice, refreshBilling } from "@/lib/phone-invoices.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/invoices/$id/payment-received")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "confirmInvoicePaymentReceived",
        summary: "The company that issued the invoice confirms it received payment, which marks the invoice paid.",
        input: InvoicePaymentInput,
        output: InvoiceDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const invoice = await loadInvoice(supabase, userId, request, input.id);
          if (!invoice.detail.actions.canConfirmReceived) throw apiError(409, "This invoice can't be marked paid right now.");
          const saved = await supabase.rpc("confirm_invoice_payment_received", {
            _invoice_id: input.id,
            _received_on: input.date,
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
