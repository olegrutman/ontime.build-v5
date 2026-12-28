import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { ApproveOrderInput, OrderDetail, ownerBillingError } from "@/lib/api-schemas/orders";
import { loadOrder, recordDecision, refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/orders/$id/approve")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "approveOrder",
        summary: "Approves an order waiting on the signed-in person's company, through the website's own approval rules.",
        input: ApproveOrderInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const order = await loadOrder(supabase, userId, request, input.id);
          if (order.mode === "none") throw apiError(409, "This order isn't waiting on your company's approval.");
          if (!order.detail.review.canApprove) throw apiError(409, order.detail.review.note ?? "This order can't be approved here.");

          if (order.mode === "crew") {
            const approved = await supabase.rpc("approve_crew_change_order", { _co_id: input.id, _keep_internal: false });
            if (approved.error) throw refusal(approved.error);
            await recordDecision(supabase, userId, order, { action: "approved_fc", amount: order.detail.amount || null });
            return (await loadOrder(supabase, userId, request, input.id)).detail;
          }

          const billing = ownerBillingError(input);
          if (billing) throw apiError(400, billing);
          // Several items: the ones still undecided are accepted, then the review is finished in one approval.
          if (order.itemCount > 1 && order.pendingItemIds.length > 0) {
            const decided = await supabase.rpc("review_co_line_items", {
              _co_id: input.id,
              _decisions: order.pendingItemIds.map((id) => ({ id, decision: "approved" })),
            });
            if (decided.error) throw refusal(decided.error);
          }
          const approved = await supabase.rpc("approve_change_order_atomic", {
            _co_id: input.id,
            _pass_to_owner: input.billOwner === true,
            ...(input.billOwner && input.ownerMarkupPercent !== undefined ? { _owner_markup_percent: input.ownerMarkupPercent } : {}),
            ...(!input.billOwner && input.notBilledReason ? { _not_passed_reason: input.notBilledReason } : {}),
          });
          if (approved.error) throw refusal(approved.error);
          const result = approved.data as { already_approved?: boolean; status?: string; approved_amount?: number | null } | null;
          if (!result?.already_approved) {
            const isApproved = result?.status === "approved";
            await recordDecision(supabase, userId, order, {
              action: isApproved ? "approved" : "rejected",
              amount: isApproved ? Number(result?.approved_amount ?? 0) : null,
              alert: isApproved ? "approved" : "rejected",
            });
          }
          return (await loadOrder(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
