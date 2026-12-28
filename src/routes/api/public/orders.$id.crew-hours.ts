import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { crewDecisionsError, OrderDetail, ReviewCrewHoursInput } from "@/lib/api-schemas/orders";
import { loadOrder, refusal } from "@/lib/phone-orders.server";

export const Route = createFileRoute("/api/public/orders/$id/crew-hours")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "reviewCrewHours",
        summary: "Accepts or rejects every crew entry waiting on the signed-in person's company, in one review, through the website's own rules.",
        input: ReviewCrewHoursInput,
        output: OrderDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const order = await loadOrder(supabase, userId, request, input.id);
          const review = order.detail.crewReview;
          if (!review || review.submissionId !== input.submissionId) {
            throw apiError(409, "These hours changed or were already reviewed. Refresh and look again.");
          }
          const problem = crewDecisionsError(review.entries.map((entry) => entry.id), input.decisions);
          if (problem) throw apiError(400, problem);

          // One call decides every entry, or none: the database validates the whole batch first.
          const confirmed = await supabase.rpc("confirm_crew_pricing_review", {
            _submission_id: input.submissionId,
            _decisions: input.decisions.map((decision) => ({
              id: decision.entryId,
              decision: decision.accept ? "approved" : "rejected",
              note: decision.accept ? null : (decision.reason?.trim() ?? null),
            })),
          });
          if (confirmed.error) throw refusal(confirmed.error);
          return (await loadOrder(supabase, userId, request, input.id)).detail;
        },
      }),
    ),
  },
});
