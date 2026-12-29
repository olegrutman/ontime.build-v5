import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { ProposalPdf } from "@/lib/api-schemas/proposals";
import { proposalPdf } from "@/lib/phone-proposals.server";

export const Route = createFileRoute("/api/public/proposals/$id/pdf")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "getProposalPdf",
        summary: "The quote's PDF from the website's own generator, as base64 for the phone to open or share.",
        input: z.object({ id: z.uuid() }),
        output: ProposalPdf,
        handler: async ({ input, supabase, userId }) => proposalPdf(supabase, userId, input.id),
      }),
    ),
  },
});
