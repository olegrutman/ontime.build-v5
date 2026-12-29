import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiGet, apiHandlers } from "@/lib/api-route";
import { ReturnDetail, ReturnInput } from "@/lib/api-schemas/returns";
import { siteUrl } from "@/lib/api-site";
import { loadReturnDetail, removeDraftReturn, returnRefusal } from "@/lib/phone-returns.server";

export const Route = createFileRoute("/api/public/returns/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getReturn",
        summary: "One return as the signed-in person's company sees it, with its items, credit and what it may do next.",
        input: ReturnInput,
        output: ReturnDetail,
        handler: async ({ input, supabase, userId, request }) => (await loadReturnDetail(supabase, userId, input.id, siteUrl(request))).detail,
      }),
      apiDelete({
        name: "deleteReturn",
        summary: "Deletes the company's own draft return.",
        input: ReturnInput,
        output: z.object({ deleted: z.boolean() }),
        handler: async ({ input, supabase, userId, request }) => {
          try {
            await removeDraftReturn(supabase, userId, input.id, siteUrl(request));
          } catch (error) {
            throw returnRefusal(error);
          }
          return { deleted: true };
        },
      }),
    ),
  },
});
