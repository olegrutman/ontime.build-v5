import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { InvoiceDetail, RejectInvoiceInput } from "@/lib/api-schemas/invoices";
import { loadInvoice, refreshBilling } from "@/lib/phone-invoices.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/invoices/$id/reject")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "rejectInvoice",
        summary: "Returns a whole submitted invoice to the company that sent it, with a reason.",
        input: RejectInvoiceInput,
        output: InvoiceDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const invoice = await loadInvoice(supabase, userId, request, input.id);
          if (!invoice.detail.actions.canReject) throw apiError(409, "This invoice isn't waiting on your company's approval.");
          const rejected = await supabase
            .from("invoices")
            .update({ status: "REJECTED", rejected_at: new Date().toISOString(), rejected_by: userId, rejection_reason: input.reason })
            .eq("id", input.id)
            .eq("status", "SUBMITTED")
            .select("id")
            .maybeSingle();
          if (rejected.error) throw refusal(rejected.error);
          // Nothing changed: someone else decided it first, or this account may not reject it.
          if (!rejected.data) throw apiError(409, "This invoice couldn't be rejected. Refresh and try again.");
          await refreshBilling(supabase, invoice.projectId);
          return (await loadInvoice(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
