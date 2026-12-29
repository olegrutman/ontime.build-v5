import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { SaveInvoiceInput, SavedInvoice } from "@/lib/api-schemas/invoice-create";
import { saveInvoice } from "@/lib/phone-invoice-create.server";
import { refreshBilling } from "@/lib/phone-invoices.server";

export const Route = createFileRoute("/api/public/projects/$id/invoices")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "saveInvoice",
        summary: "Saves a draft invoice made from orders, or rewrites the draft named in edit; the server works out every line and amount.",
        input: SaveInvoiceInput,
        output: SavedInvoice,
        handler: async ({ input, supabase, userId }) => {
          const saved = await saveInvoice(supabase, userId, input);
          await refreshBilling(supabase, input.id);
          return saved;
        },
      }),
    ),
  },
});
