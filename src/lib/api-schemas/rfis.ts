import { z } from "zod/v4";

import { RFI_FILTERS, RFI_URGENCIES, rfiCounts, rfiRights, rfiStatusMark, type RfiMarkVariant } from "../rfiView";
import { toIso } from "./today";

const Tone = z.enum(["green", "amber", "red", "neutral"]);
const TONE: Record<RfiMarkVariant, z.infer<typeof Tone>> = { healthy: "green", watch: "amber", at_risk: "red", info: "neutral", neutral: "neutral" };
const URGENCY_VALUES = RFI_URGENCIES.map((urgency) => urgency.value) as [string, ...string[]];

/** One RFI as the list card shows it. */
export const RfiRow = z.object({
  id: z.uuid(),
  // "RFI-003".
  number: z.string(),
  title: z.string(),
  question: z.string(),
  // open, answered, closed or void, as saved; statusLabel is the website's word for it.
  status: z.string(),
  statusLabel: z.string(),
  tone: Tone,
  // The website's word for the urgency, or null when it is Normal and the card says nothing.
  urgencyLabel: z.string().nullable(),
  fromCompany: z.string().nullable(),
  toCompany: z.string().nullable(),
  // The day as saved, "2026-06-18".
  dueDate: z.string().nullable(),
  // Open and sent to the signed-in person's company.
  yourMove: z.boolean(),
});

export const ProjectRfis = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  rfis: z.array(RfiRow),
  // The website's tabs with their counts; key "ALL" shows every RFI.
  filters: z.array(z.object({ key: z.string(), label: z.string(), count: z.number() })),
  // Whether this person's company is on the project and may ask.
  canCreate: z.boolean(),
  // The other companies on the project a question can be sent to.
  recipients: z.array(z.object({ id: z.uuid(), name: z.string() })),
  urgencies: z.array(z.object({ value: z.string(), label: z.string() })),
  url: z.string(),
});

export const RfiDetail = RfiRow.extend({
  projectId: z.uuid(),
  projectName: z.string(),
  urgency: z.string(),
  askedAt: z.iso.datetime({ offset: true }).nullable(),
  answer: z.string().nullable(),
  answeredAt: z.iso.datetime({ offset: true }).nullable(),
  // Orders that cannot be sent until this RFI is answered; empty once it is answered or closed.
  blockedOrders: z.array(z.object({ id: z.uuid(), number: z.string(), title: z.string() })),
  actions: z.object({ canAnswer: z.boolean(), canClose: z.boolean(), canVoid: z.boolean() }),
  url: z.string(),
});

export const ProjectRfisInput = z.object({ id: z.uuid() });
export const RfiInput = z.object({ id: z.uuid() });
export const AnswerRfiInput = z.object({ id: z.uuid(), answer: z.string().trim().min(1).max(5000) });
export const CreateRfiInput = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(200),
  question: z.string().trim().min(1).max(5000),
  urgency: z.enum(URGENCY_VALUES),
  toCompanyId: z.uuid(),
  dueDate: z.string().nullable().optional(),
});

export interface RfiRecord {
  id: string;
  rfi_number: string;
  title: string;
  question: string;
  status: string;
  urgency: string;
  submitted_by_org_id: string | null;
  submitted_to_org_id: string | null;
  due_date: string | null;
}

/** The card for one RFI, in the website's words, for a person in these companies. */
export function rfiRow(rfi: RfiRecord, orgIds: readonly string[], companyName: (id: string | null) => string | null): z.input<typeof RfiRow> {
  const mark = rfiStatusMark(rfi.status);
  return {
    id: rfi.id,
    number: rfi.rfi_number,
    title: rfi.title,
    question: rfi.question,
    status: rfi.status,
    statusLabel: mark.label,
    tone: TONE[mark.variant],
    urgencyLabel: rfi.urgency === "normal" ? null : (RFI_URGENCIES.find((urgency) => urgency.value === rfi.urgency)?.label ?? rfi.urgency),
    fromCompany: companyName(rfi.submitted_by_org_id),
    toCompany: companyName(rfi.submitted_to_org_id),
    dueDate: rfi.due_date,
    yourMove: rfiRights(rfi, orgIds).canAnswer,
  };
}

export function rfiFilters(rfis: readonly { status: string }[]): z.input<typeof ProjectRfis>["filters"] {
  const counts = rfiCounts(rfis);
  const byKey: Record<string, number> = { ALL: counts.all, open: counts.open, answered: counts.answered, closed: counts.closed };
  return RFI_FILTERS.map((filter) => ({ key: filter.key, label: filter.label, count: byKey[filter.key] ?? 0 }));
}

/** What is wrong with a typed due day; null when it is empty or a real calendar day. */
export function rfiDueProblem(day: string | null | undefined): string | null {
  if (!day) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  const date = match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : null;
  return date && date.toISOString().slice(0, 10) === day ? null : "Choose a real due date.";
}

export { toIso };
