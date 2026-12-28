import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { InvoiceDetail, lineRejectionsError, ReviewInvoiceLinesInput } from "@/lib/api-schemas/invoices";
import { loadInvoice } from "@/lib/phone-invoices.server";
import { refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/invoices/$id/review-lines")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "reviewInvoiceLines",
        summary: "Approves a submitted invoice except the chosen lines, which return to the sender as a rejected invoice with a reason each.",
        input: ReviewInvoiceLinesInput,
        output: InvoiceDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const invoice = await loadInvoice(supabase, userId, request, input.id);
          if (!invoice.detail.actions.canApprove) throw apiError(409, "This invoice isn't waiting on your company's approval.");
          const problem = lineRejectionsError(invoice.detail.lines.map((line) => line.id), input.rejections);
          if (problem) throw apiError(400, problem);
          // One database step checks the receiving company, moves the rejected lines to a rejected invoice,
          // approves the rest and refreshes billed-to-date together.
          const reviewed = await supabase.rpc("approve_invoice_with_line_rejections", {
            _invoice_id: input.id,
            _rejections: input.rejections.map((entry) => ({ line_id: entry.lineId, reason: entry.reason.trim() })),
          });
          if (reviewed.error) throw refusal(reviewed.error);
          return (await loadInvoice(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
