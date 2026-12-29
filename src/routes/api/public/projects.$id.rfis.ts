import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { CreateRfiInput, ProjectRfis, ProjectRfisInput, RfiDetail } from "@/lib/api-schemas/rfis";
import { siteUrl } from "@/lib/api-site";
import { refusal } from "@/lib/phone-orders.server";
import { createRfi, loadProjectRfis, loadRfi } from "@/lib/phone-rfis.server";

export const Route = createFileRoute("/api/public/projects/$id/rfis")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listProjectRfis",
        summary: "A project's RFIs, newest first, with the status tabs and the companies a new one can go to.",
        input: ProjectRfisInput,
        output: ProjectRfis,
        handler: ({ input, supabase, userId, request }) => loadProjectRfis(supabase, userId, input.id, siteUrl(request)),
      }),
      apiPost({
        name: "createRfi",
        summary: "Asks another company on the project a question.",
        input: CreateRfiInput,
        output: RfiDetail,
        handler: async ({ input, supabase, userId, request }) => {
          let id: string;
          try {
            id = await createRfi(supabase, userId, input);
          } catch (error) {
            throw refusal(error as { code?: string; message?: string });
          }
          return loadRfi(supabase, userId, id, siteUrl(request));
        },
      }),
    ),
  },
});
