import { createFileRoute } from "@tanstack/react-router";

import { apiDelete, apiHandlers, apiPut } from "@/lib/api-route";
import { FinishingCostsInput, FinishingCostsRemoveInput, FinishingCostsSaved } from "@/lib/api-schemas/reports";
import { removeFinishingCosts, saveFinishingCosts } from "@/lib/phone-reports.server";

export const Route = createFileRoute("/api/public/reports/finishing-costs")({
  server: {
    handlers: apiHandlers(
      apiPut({
        name: "saveFinishingCosts",
        summary: "Saves the company's own finishing-cost number for a project's report; it replaces the calculated one until removed.",
        input: FinishingCostsInput,
        output: FinishingCostsSaved,
        handler: ({ input, supabase, userId }) => saveFinishingCosts(supabase, userId, input),
      }),
      apiDelete({
        name: "removeFinishingCosts",
        summary: "Removes the company's saved finishing-cost number for a project, so the calculation is used again.",
        input: FinishingCostsRemoveInput,
        output: FinishingCostsSaved,
        handler: ({ input, supabase, userId }) => removeFinishingCosts(supabase, userId, input.projectId),
      }),
    ),
  },
});
