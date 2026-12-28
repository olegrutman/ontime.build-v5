import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { InvoiceDetail, RemoveInvoicePaymentInput } from "@/lib/api-schemas/invoices";
import { loadInvoice, refreshBilling } from "@/lib/phone-invoices.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/invoices/$id/payment-remove")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "removeInvoicePayment",
        summary: "A company removes its own payment entry (sent, or received) with a reason; the entry stays in the history.",
        input: RemoveInvoicePaymentInput,
        output: InvoiceDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const invoice = await loadInvoice(supabase, userId, request, input.id);
          const { canRemoveSent, canRemoveReceived } = invoice.detail.actions;
          if (!canRemoveSent && !canRemoveReceived) throw apiError(409, "There is no payment entry of your company's to remove on this invoice.");
          // The database decides which entry this is from the invoice's state and checks it is the caller's own.
          const saved = await supabase.rpc("correct_invoice_payment", { _invoice_id: input.id, _reason: input.reason });
          if (saved.error) throw refusal(saved.error);
          await refreshBilling(supabase, invoice.projectId);
          return (await loadInvoice(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
