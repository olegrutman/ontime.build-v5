import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { PurchaseOrderInvoiceForm, PurchaseOrderInvoiceInput, PurchaseOrderInvoiceResult } from "@/lib/api-schemas/purchase-order-extras";
import { PurchaseOrderIdInput } from "@/lib/api-schemas/purchase-orders";
import { siteUrl } from "@/lib/api-site";
import { createPurchaseOrderInvoice, loadPurchaseOrderInvoiceForm } from "@/lib/phone-po-extras.server";

export const Route = createFileRoute("/api/public/purchase-orders/$id/invoice")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPurchaseOrderInvoiceForm",
        summary: "What the website's invoice dialog for a purchase order shows: its lines, totals, agreements and suggested numbers.",
        input: PurchaseOrderIdInput,
        output: PurchaseOrderInvoiceForm,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Purchase order not found");
          return loadPurchaseOrderInvoiceForm(supabase, userId, input.id, siteUrl(request), new Date());
        },
      }),
      apiPost({
        name: "createPurchaseOrderInvoice",
        summary: "Saves a draft invoice from a purchase order: a supplier's for a delivered order, or a Subcontractor's bill to the General Contractor.",
        input: PurchaseOrderInvoiceInput,
        output: PurchaseOrderInvoiceResult,
        handler: async ({ input, supabase, userId, request }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Purchase order not found");
          return createPurchaseOrderInvoice(supabase, userId, input, siteUrl(request));
        },
      }),
    ),
  },
});
