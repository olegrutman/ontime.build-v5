import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { InvoiceDetail, InvoiceIdInput } from "@/lib/api-schemas/invoices";
import { invoiceReviseFields } from "@/lib/invoiceStatusChange";
import { loadInvoice, senderStatusChange } from "@/lib/phone-invoices.server";

export const Route = createFileRoute("/api/public/invoices/$id/revise")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "reviseInvoice",
        summary: "Takes the company's own returned invoice back to a draft so it can be corrected and sent again.",
        input: InvoiceIdInput,
        output: InvoiceDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const invoice = await loadInvoice(supabase, userId, request, input.id);
          if (!invoice.detail.actions.canRevise) {
            throw apiError(409, invoice.detail.status === "REJECTED" && invoice.detail.sentByMe ? "This invoice is revised on the website." : "Only an invoice that was returned to your company can be revised.");
          }
          await senderStatusChange(supabase, userId, invoice, { status: "DRAFT", from: "REJECTED", fields: invoiceReviseFields(invoice.revisionCount) });
          return (await loadInvoice(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
