import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { SaveBulkInvoicesInput, SavedBulkInvoices } from "@/lib/api-schemas/sov";
import { refreshBilling } from "@/lib/phone-invoices.server";
import { refusal } from "@/lib/phone-orders.server";
import { saveBulkInvoices } from "@/lib/phone-sov.server";

export const Route = createFileRoute("/api/public/projects/$id/bulk-invoices")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "saveBulkOrderInvoices",
        summary: "Bills several approved change orders in full as itemized drafts: one invoice per agreement, or one per change order.",
        input: SaveBulkInvoicesInput,
        output: SavedBulkInvoices,
        handler: async ({ input, supabase, userId }) => {
          let saved;
          try {
            saved = await saveBulkInvoices(supabase, userId, input);
          } catch (error) {
            throw refusal(error as { code?: string; message?: string });
          }
          await refreshBilling(supabase, input.id);
          return saved;
        },
      }),
    ),
  },
});
