import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { OrderDetail } from "@/lib/api-schemas/orders";
import { siteUrl } from "@/lib/api-site";
import { requestOutsideApproval } from "@/lib/phone-order-send.server";
import { loadOrder, refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/orders/$id/outside-approval")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "requestOrderOutsideApproval",
        summary:
          "Asks someone outside Ontime (owner, architect, or a General Contractor who is not on Ontime) to sign the order off: saves the signing link, emails it, and records it in the order's history, as the website's External Approvals card does.",
        input: z.object({ id: z.uuid(), type: z.enum(["owner", "architect"]), email: z.email().max(200) }),
        // `delivered` is false when the email could not be sent; the signing link on the order works either way.
        output: z.object({ order: OrderDetail, delivered: z.boolean() }),
        handler: async ({ input, supabase, userId, request }) => {
          const order = await loadOrder(supabase, userId, request, input.id);
          let delivered = false;
          try {
            delivered = await requestOutsideApproval(supabase, userId, order.detail.outside ? order.sendContext : null, {
              type: input.type,
              email: input.email,
              site: siteUrl(request),
            });
          } catch (error) {
            throw refusal(error as { code?: string; message?: string });
          }
          return { order: (await loadOrder(supabase, userId, request, input.id)).detail, delivered };
        },
      }),
    ),
  },
});
