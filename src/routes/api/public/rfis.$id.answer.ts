import { createFileRoute } from "@tanstack/react-router";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { AnswerRfiInput, RfiDetail } from "@/lib/api-schemas/rfis";
import { siteUrl } from "@/lib/api-site";
import { refusal } from "@/lib/phone-orders.server";
import { loadRfi } from "@/lib/phone-rfis.server";

export const Route = createFileRoute("/api/public/rfis/$id/answer")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "answerRfi",
        summary: "Answers an open RFI sent to the caller's company.",
        input: AnswerRfiInput,
        output: RfiDetail,
        handler: async ({ input, supabase, userId, request }) => {
          const rfi = await loadRfi(supabase, userId, input.id, siteUrl(request));
          if (!rfi.actions.canAnswer) throw apiError(409, "Only the company this RFI was sent to can answer it, while it is open.");
          const saved = await supabase
            .from("rfis")
            .update({ answer: input.answer, status: "answered", answered_by_user_id: userId, answered_at: new Date().toISOString() })
            .eq("id", input.id)
            .eq("status", "open")
            .select("id")
            .maybeSingle();
          if (saved.error) throw refusal(saved.error);
          // Nothing changed: someone else got there first.
          if (!saved.data) throw apiError(409, "This RFI changed while you were looking at it. Refresh and try again.");
          return loadRfi(supabase, userId, input.id, siteUrl(request));
        },
      }),
    ),
  },
});
