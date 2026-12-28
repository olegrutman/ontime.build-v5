import { createFileRoute } from "@tanstack/react-router";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { AlertList, alertPath } from "@/lib/api-schemas/alerts";
import { toIso } from "@/lib/api-schemas/today";
import { siteUrl } from "@/lib/api-site";

export const Route = createFileRoute("/api/public/alerts")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listAlerts",
        summary: "The signed-in person's unread alerts, newest first (the website's bell).",
        output: AlertList,
        handler: async ({ supabase, request }) => {
          // The website's own reader: it applies who an alert is addressed to.
          const { data, error } = await supabase.rpc("get_my_notifications", { _limit: 50, _offset: 0 });
          if (error) throw error;
          const site = siteUrl(request);
          return {
            alerts: (data ?? [])
              .filter((row) => !row.is_read)
              .map((row) => ({
                id: row.id,
                title: row.title,
                body: row.body?.trim() || null,
                createdAt: toIso(row.created_at),
                url: `${site}${alertPath(row.type, row.action_url)}`,
              })),
          };
        },
      }),
    ),
  },
});
