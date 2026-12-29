import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { ProposalRow } from "@/lib/api-schemas/proposals";
import { setProposalStatus } from "@/lib/phone-proposals.server";

export const Route = createFileRoute("/api/public/proposals/$id/status")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setProposalStatus",
        summary: "Moves one of the caller's company's quotes on: a draft to sent, a sent quote to accepted or declined.",
        input: z.object({ id: z.uuid(), status: z.enum(["sent", "accepted", "declined"]) }),
        output: ProposalRow,
        handler: async ({ input, supabase, userId }) => setProposalStatus(supabase, userId, input.id, input.status),
      }),
    ),
  },
});
