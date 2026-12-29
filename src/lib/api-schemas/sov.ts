import { z } from "zod/v4";

import type { SovMark } from "../sovView";

/*
 * The Schedule of Values on the phone: each agreement's schedule as the website's page shows it, and billing
 * against it. The phone sends only what was ticked and typed; the server works out every line and amount with the
 * website's own rules (src/lib/sovInvoiceBuild.ts).
 */

const money = z.number();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Tone = z.enum(["green", "amber", "red", "neutral"]);

export const SOV_MARK_TONE: Record<SovMark["kind"], z.infer<typeof Tone>> = { billing: "green", locked: "amber", invalid: "red", valid: "green" };

export const SovLine = z.object({
  id: z.uuid(),
  name: z.string(),
  // "Equipment" or "Custom"; null for an ordinary line.
  tag: z.string().nullable(),
  pct: z.number(),
  value: money,
  // "$6,249 billed (100%)", with the overbilled amount when the line took more than its value.
  billedLabel: z.string(),
  overbilled: z.boolean(),
  // How much of the line is billed, 0 to 100, for the bar.
  billedPct: z.number(),
  remaining: money,
});

export const SovCard = z.object({
  id: z.uuid(),
  // "IMIS → Haley Custom Homes".
  name: z.string(),
  // "Contract" or "Work Order".
  kind: z.string(),
  // "$150,000 • 18 items".
  summary: z.string(),
  // "+ $46,604 in approved COs (billed separately)".
  extra: z.string().nullable(),
  // "100% billed • $149,994 / $150,000"; null for a schedule without a value.
  billedSummary: z.string().nullable(),
  billedPct: z.number(),
  // "Billing Active", "Locked", "100%" or the percent the lines add up to.
  marks: z.array(z.object({ label: z.string(), tone: Tone })),
  // Why the schedule can't be edited, or how far off 100% it is.
  notice: z.string().nullable(),
  lines: z.array(SovLine),
  // "Total: 100.00% = $150,000" and "Billed: $149,994".
  total: z.string().nullable(),
  billed: z.string().nullable(),
});

export const SovOrderSchedule = z.object({
  id: z.uuid(),
  name: z.string(),
  orderId: z.uuid(),
  total: money,
  billed: money,
  pctBilled: z.number(),
  fullyBilled: z.boolean(),
  lines: z.array(z.object({ id: z.uuid(), name: z.string(), pct: z.number(), value: money, billed: money, remaining: money })),
});

/** Whether an invoice can be started against the schedule in the app, and why not. */
export const ScheduleInvoiceStart = z.object({
  label: z.string(),
  // "Lock SOVs for 1 contract before creating invoices."; null when an invoice can be started.
  blocker: z.string().nullable(),
});

export const ProjectSchedule = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  // "Upstream Contracts (Revenue)", "Downstream Contracts (Costs)", "Main Contracts" and "Work Orders", as on the website.
  sections: z.array(z.object({ title: z.string(), schedules: z.array(SovCard) })),
  // Shown instead of the sections when the project has no contracts or no schedule yet.
  empty: z.object({ title: z.string(), detail: z.string() }).nullable(),
  // Agreements this company still has to give a schedule, which is done on the website.
  missing: z.array(z.object({ id: z.uuid(), label: z.string() })),
  orderSchedules: z.array(SovOrderSchedule),
  ordersTotal: money,
  ordersBilled: money,
  newInvoice: ScheduleInvoiceStart.nullable(),
  url: z.string(),
});

export const ProjectScheduleInput = z.object({ id: z.string() });

/* ── Billing ── */

export const ScheduleBillLine = z.object({
  id: z.uuid(),
  name: z.string(),
  // An equipment line is billed by amount, every other line by percent.
  equipment: z.boolean(),
  value: money,
  previousPct: z.number(),
  previousAmount: money,
  remainingAmount: money,
  maxPct: z.number(),
  // What the invoice being revised already bills on this line.
  startPct: z.number(),
  startAmount: money,
});

export const ScheduleBillTarget = z.object({
  // "contract:<id>" or "order:<id>".
  key: z.string(),
  // "Base Contracts" or "Approved Change Orders".
  group: z.string(),
  label: z.string(),
  // A fully billed change order is listed but can't be chosen.
  disabled: z.boolean(),
  // Billed line by line on a schedule, or as one amount.
  method: z.enum(["lines", "amount"]),
  retainagePct: z.number(),
  // Shown instead of the lines when the schedule can't be billed yet.
  problem: z.string().nullable(),
  lines: z.array(ScheduleBillLine),
  order: z
    .object({
      title: z.string(),
      scope: z.string().nullable(),
      ref: z.string(),
      // "IMIS → Haley Custom Homes · Contract $196,044".
      under: z.string(),
      total: money,
      billed: money,
      remaining: money,
      previousPct: z.number(),
      maxPct: z.number(),
    })
    .nullable(),
});

export const ScheduleInvoiceBuilder = z.object({
  projectId: z.uuid(),
  projectName: z.string(),
  // Why an invoice can't be started here; null when it can.
  blocker: z.string().nullable(),
  // Approved orders could not be read; the schedule can still be billed.
  note: z.string().nullable(),
  targets: z.array(ScheduleBillTarget),
  bulk: z
    .object({
      orders: z.array(z.object({ id: z.uuid(), label: z.string(), detail: z.string(), remaining: money, contractId: z.uuid() })),
      // "1 partially billed order is not included in this bulk invoice." and where to bill it instead.
      partialNote: z.string().nullable(),
    })
    .nullable(),
  // The invoice being revised: its schedule is fixed and saving sends it again.
  edit: z.object({ id: z.uuid(), number: z.string(), targetKey: z.string(), periodStart: day.nullable(), periodEnd: day.nullable(), notes: z.string().nullable() }).nullable(),
});

export const ScheduleInvoiceBuilderInput = z.object({ id: z.string(), edit: z.string().optional() });

export const SaveScheduleInvoiceInput = z.object({
  id: z.uuid(),
  edit: z.uuid().optional(),
  target: z.string().max(60),
  // Ticked lines: a percent for work, an amount for equipment.
  lines: z.array(z.object({ id: z.uuid(), pct: z.number().min(0).max(100).optional(), amount: z.number().min(0).optional() })).max(1000),
  // A change order billed as one amount.
  amount: z.number().min(0).optional(),
  periodStart: day,
  periodEnd: day,
  notes: z.string().max(2000).optional(),
});

export const SaveBulkInvoicesInput = z.object({
  id: z.uuid(),
  orderIds: z.array(z.uuid()).min(1).max(200),
  // One invoice per agreement, or one per change order.
  combine: z.boolean(),
  periodStart: day,
  periodEnd: day,
  notes: z.string().max(2000).optional(),
});

export const SavedBulkInvoices = z.object({ count: z.number(), firstId: z.uuid(), message: z.string() });
