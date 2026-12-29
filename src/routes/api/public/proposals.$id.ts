import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers, apiPut } from "@/lib/api-route";
import { ProposalRow, UpdateProposalInput } from "@/lib/api-schemas/proposals";
import { refusal } from "@/lib/phone-orders.server";
import { deleteProposal, updateProposal } from "@/lib/phone-proposals.server";

export const Route = createFileRoute("/api/public/proposals/$id")({
  server: {
    handlers: apiHandlers(
      apiPut({
        name: "updateProposal",
        summary: "Saves changes to one of the caller's company's quotes: cover, client, terms, bundled work orders and payment schedule.",
        input: UpdateProposalInput,
        output: ProposalRow,
        handler: async ({ input, supabase, userId }) => {
          const { id, ...values } = input;
          try {
            return await updateProposal(supabase, userId, id, values);
          } catch (error) {
            throw refusal(error as { code?: string; message?: string });
          }
        },
      }),
      apiDelete({
        name: "deleteProposal",
        summary: "Deletes one of the caller's company's quotes. The work orders inside it are untouched.",
        input: z.object({ id: z.uuid() }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          await deleteProposal(supabase, userId, input.id);
          return { id: input.id };
        },
      }),
    ),
  },
});
