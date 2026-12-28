import { z } from "zod/v4";

/** One unread alert for the signed-in person. */
export const Alert = z.object({
  id: z.uuid(),
  title: z.string(),
  body: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }).nullable(),
  // The website page the alert is about.
  url: z.string(),
});

export const AlertList = z.object({ alerts: z.array(Alert) });

// These are answered on the dashboard; their saved link may point at something that no longer exists (same as the website).
const DASHBOARD_TYPES = new Set(["PROJECT_INVITE", "WORK_ITEM_INVITE", "JOIN_REQUEST"]);

/** The website path an alert opens, always inside the site. */
export function alertPath(type: string, actionUrl: string | null | undefined): string {
  if (DASHBOARD_TYPES.has(type)) return "/dashboard";
  const path = actionUrl?.trim();
  // Only a path on this site: never a link somewhere else.
  return path && path.startsWith("/") && !path.startsWith("//") ? path : "/dashboard";
}
