import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ProposalForm } from "@/lib/api-schemas/proposals";
import { loadProposalForm, proposalSummary } from "@/lib/phone-proposals.server";

export const Route = createFileRoute("/api/public/projects/$id/proposal-form")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProposalForm",
        summary: "Everything the quote builder shows: who the quote is from and to, the work orders it can bundle with the company's price for each, and the saved quote when one is being edited.",
        input: z.object({ id: z.string(), proposalId: z.string().optional() }),
        output: ProposalForm,
        handler: async ({ input, supabase, userId }) => {
          if (!z.uuid().safeParse(input.id).success) throw apiError(404, "Project not found");
          if (input.proposalId !== undefined && !z.uuid().safeParse(input.proposalId).success) throw apiError(404, "Quote not found");
          return loadProposalForm(supabase, userId, input.id, input.proposalId ?? null);
        },
      }),
      apiPost({
        name: "writeProposalSummary",
        summary: "Writes the quote's intro paragraph for the chosen work orders with the website's AI summary writer.",
        input: z.object({ id: z.string(), orderIds: z.array(z.uuid()).min(1).max(60), scopeType: z.enum(["labor_only", "labor_materials", "labor_materials_equipment"]) }),
        output: z.object({ summary: z.string() }),
        handler: async ({ input, supabase }) => ({ summary: await proposalSummary(supabase, input.orderIds, input.scopeType) }),
      }),
    ),
  },
});
