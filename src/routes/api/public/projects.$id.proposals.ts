import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { CreateProposalInput, ProjectProposals, ProposalRow } from "@/lib/api-schemas/proposals";
import { refusal } from "@/lib/phone-orders.server";
import { createProposal, loadProjectProposals } from "@/lib/phone-proposals.server";

export const Route = createFileRoute("/api/public/projects/$id/proposals")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProjectProposals",
        summary: "The quotes / proposals the caller's company has written on a project, as the website's card lists them.",
        input: z.object({ id: z.string() }),
        output: ProjectProposals,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          return loadProjectProposals(supabase, userId, input.id);
        },
      }),
      apiPost({
        name: "createProposal",
        summary: "Saves a new quote bundling work orders, through the website builder's own checks and save; every amount is priced on the server.",
        input: CreateProposalInput,
        output: ProposalRow,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          const { id, ...values } = input;
          try {
            return await createProposal(supabase, userId, id, values);
          } catch (error) {
            throw refusal(error as { code?: string; message?: string });
          }
        },
      }),
    ),
  },
});
