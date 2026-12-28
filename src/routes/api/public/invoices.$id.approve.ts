import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { InvoiceDetail, InvoiceIdInput } from "@/lib/api-schemas/invoices";
import { loadInvoice } from "@/lib/phone-invoices.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/invoices/$id/approve")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "approveInvoice",
        summary: "Approves every line of a submitted invoice sent to the signed-in person's company.",
        input: InvoiceIdInput,
        output: InvoiceDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const invoice = await loadInvoice(supabase, userId, request, input.id);
          if (!invoice.detail.actions.canApprove) throw apiError(409, "This invoice isn't waiting on your company's approval.");
          // One database step checks the receiving company, approves and refreshes billed-to-date together.
          const approved = await supabase.rpc("approve_invoice_with_line_rejections", { _invoice_id: input.id, _rejections: [] });
          if (approved.error) throw refusal(approved.error);
          return (await loadInvoice(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
