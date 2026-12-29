import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { ReturnBuilder, ReturnBuilderInput } from "@/lib/api-schemas/returns";
import { loadReturnBuilder } from "@/lib/phone-returns.server";

export const Route = createFileRoute("/api/public/projects/$id/return-builder")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getReturnBuilder",
        summary: "What the return form needs: the project's suppliers, one supplier's delivered items still open to return, and the choices.",
        input: ReturnBuilderInput,
        output: ReturnBuilder,
        handler: ({ input, supabase, userId }) => loadReturnBuilder(supabase, userId, input.id, input.supplierId),
      }),
    ),
  },
});
