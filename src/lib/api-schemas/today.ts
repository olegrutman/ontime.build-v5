import { z } from "zod/v4";

/** One thing waiting on the signed-in person's company, in the words the website uses. */
export const TodayItem = z.object({
  id: z.string(),
  kind: z.enum(["invoice", "order", "field_report", "invite"]),
  title: z.string(),
  projectId: z.uuid(),
  projectName: z.string(),
  // The company that sent it, when the caller may read its name.
  fromCompany: z.string().nullable(),
  // Invoices only: the invoice total the caller's company is asked to approve.
  amount: z.number().nullable(),
  // When it started waiting.
  since: z.iso.datetime({ offset: true }).nullable(),
  // The website page where the person acts on it.
  url: z.string(),
});

export const Today = z.object({ items: z.array(TodayItem) });

export interface OrderParties {
  org_id: string;
  assigned_to_org_id: string | null;
  originating_org_id: string | null;
}

/**
 * A submitted order needs the viewer's review only when it was sent to one of their companies by another one;
 * an order their own company wrote or started is waiting on someone else (same rule as the website's project cards).
 */
export function orderNeedsReview(order: OrderParties, orgIds: readonly string[]): boolean {
  if (!order.assigned_to_org_id || !orgIds.includes(order.assigned_to_org_id)) return false;
  if (orgIds.includes(order.org_id)) return false;
  return !(order.originating_org_id && orgIds.includes(order.originating_org_id));
}

/** Postgres timestamps as the offset ISO strings the phone contract promises. */
export function toIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}
