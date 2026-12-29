import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { SubmitInvoiceInput } from "@/lib/api-schemas/invoice-create";
import { InvoiceDetail } from "@/lib/api-schemas/invoices";
import { invoiceSubmitFields } from "@/lib/invoiceStatusChange";
import { loadInvoice, senderStatusChange } from "@/lib/phone-invoices.server";

export const Route = createFileRoute("/api/public/invoices/$id/submit")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "submitInvoice",
        summary: "Sends the company's own draft invoice for approval, with or without a PDF copy on the notification.",
        input: SubmitInvoiceInput,
        output: InvoiceDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const invoice = await loadInvoice(supabase, userId, request, input.id);
          if (!invoice.detail.actions.canSubmit) throw apiError(409, "Only your company's own draft can be sent.");
          if (invoice.detail.lines.length === 0) throw apiError(409, "This invoice has no lines to send.");
          // The document has to exist before the status change fires the alert email; sending never fails for want of it.
          if (input.attachPdf) {
            const pdf = await supabase.functions.invoke("generate-invoice-pdf", {
              body: { invoice_id: input.id, submitting: true, show_full_scope: input.fullScope ?? false },
            });
            if (pdf.error) console.warn("Invoice PDF was not attached:", pdf.error.message);
          } else {
            await supabase.from("invoices").update({ invoice_pdf_url: null, invoice_pdf_generated_at: null }).eq("id", input.id);
          }
          await senderStatusChange(supabase, userId, invoice, { status: "SUBMITTED", from: "DRAFT", fields: invoiceSubmitFields(userId) });
          return (await loadInvoice(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
