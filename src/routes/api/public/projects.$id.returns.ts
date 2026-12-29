import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { CreateReturnInput, ProjectReturns, ProjectReturnsInput, ReturnDetail } from "@/lib/api-schemas/returns";
import { siteUrl } from "@/lib/api-site";
import { loadProjectReturns, loadReturnDetail, returnRefusal, submitNewReturn } from "@/lib/phone-returns.server";

export const Route = createFileRoute("/api/public/projects/$id/returns")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProjectReturns",
        summary: "A project's material returns as the signed-in person's company sees them, newest first, with the status filter.",
        input: ProjectReturnsInput,
        output: ProjectReturns,
        handler: ({ input, supabase, userId, request }) => loadProjectReturns(supabase, userId, input.id, siteUrl(request)),
      }),
      apiPost({
        name: "createReturn",
        summary: "Submits a return of delivered material to a supplier on the project.",
        input: CreateReturnInput,
        output: ReturnDetail,
        handler: async ({ input, supabase, userId, request }) => {
          let id: string;
          try {
            id = await submitNewReturn(supabase, userId, input);
          } catch (error) {
            throw returnRefusal(error);
          }
          return (await loadReturnDetail(supabase, userId, id, siteUrl(request))).detail;
        },
      }),
    ),
  },
});
