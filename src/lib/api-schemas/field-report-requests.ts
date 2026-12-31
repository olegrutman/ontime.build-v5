import { z } from "zod/v4";

import { DAY_OPTIONS, HOUR_OPTIONS, REQUEST_KINDS, blankDraft, formatDays, formatHour, kindLabel, mountainTime, optionsWithoutRule, ruleStatus, textsNotSetUp, type RequestOption, type RequestRule } from "@/lib/fieldReportRequests";

const Tone = z.enum(["green", "amber", "neutral"]);
const Time = z.string().regex(/^\d{2}:\d{2}$/);

/** One request, worded as the website's list words it; the saved values ride along for the editor. */
export const RequestRow = z.object({
  id: z.uuid(),
  direction: z.enum(["sent", "received"]),
  /** The other company: the one asked (sent) or the one asking (received). */
  company: z.string(),
  /** "to Maria Lopez" for a sent request, "set by … · you can't change this" for a received one. */
  detail: z.string(),
  projectId: z.uuid(),
  project: z.string(),
  targetCompanyId: z.uuid(),
  kind: z.string(),
  kindLabel: z.string(),
  when: z.string(),
  channels: z.array(z.string()),
  textsNotSetUp: z.boolean(),
  status: z.object({ label: z.string(), tone: Tone }),
  enabled: z.boolean(),
  recipientUserId: z.uuid().nullable(),
  days: z.array(z.number().int()),
  sendTime: Time,
  viaText: z.boolean(),
  viaEmail: z.boolean(),
  skipIfSubmitted: z.boolean(),
  followupTime: Time.nullable(),
});

const Target = z.object({
  projectId: z.uuid(),
  project: z.string(),
  companyId: z.uuid(),
  company: z.string(),
  leadName: z.string().nullable(),
  people: z.array(z.object({ userId: z.uuid(), name: z.string() })),
});

export const RequestSetup = z.object({
  sent: z.array(RequestRow),
  received: z.array(RequestRow),
  /** Every job and hired company the person's company may ask. */
  targets: z.array(Target),
  /** Jobs and companies with no request yet. */
  uncovered: z.array(z.object({ projectId: z.uuid(), project: z.string(), companyId: z.uuid(), company: z.string() })),
  kinds: z.array(z.object({ value: z.string(), label: z.string() })),
  days: z.array(z.object({ value: z.number().int(), short: z.string(), label: z.string() })),
  hours: z.array(z.object({ value: Time, label: z.string() })),
  /** What a new request starts with, as on the website. */
  defaults: z.object({ kind: z.string(), days: z.array(z.number().int()), sendTime: Time, viaText: z.boolean(), viaEmail: z.boolean(), skipIfSubmitted: z.boolean(), followupTime: Time.nullable() }),
});

export const RequestHistory = z.object({
  rows: z.array(z.object({ id: z.string(), company: z.string(), project: z.string(), text: z.string(), sentAt: z.iso.datetime({ offset: true }) })),
});

export const SaveRequestInput = z.object({
  id: z.uuid().nullable(),
  projectId: z.uuid(),
  targetCompanyId: z.uuid(),
  recipientUserId: z.uuid().nullable(),
  kind: z.enum(["daily_report", "progress_photos", "material_needs"]),
  days: z.array(z.number().int().min(1).max(7)).min(1).max(7),
  sendTime: Time,
  viaText: z.boolean(),
  viaEmail: z.boolean(),
  skipIfSubmitted: z.boolean(),
  followupTime: Time.nullable(),
  enabled: z.boolean(),
});

export const RequestIdInput = z.object({ id: z.uuid() });
export const RequestEnabledInput = z.object({ id: z.uuid(), enabled: z.boolean() });
export const AskNowResult = z.object({ message: z.string(), sent: z.boolean() });

const hhmm = (value: string) => value.slice(0, 5);
const TONES = { healthy: "green", watch: "amber", neutral: "neutral" } as const;

function row(rule: RequestRule, today: number): z.input<typeof RequestRow> {
  const sent = rule.direction === "sent";
  const status = sent
    ? ruleStatus(rule, today, rule.asked_today_at ? mountainTime(rule.asked_today_at) : undefined)
    : !rule.enabled
      ? { label: "Paused", variant: "neutral" as const }
      : rule.received_today
        ? { label: "Sent today", variant: "healthy" as const }
        : rule.days.includes(today)
          ? { label: `Due today ${formatHour(rule.send_time)}`, variant: "watch" as const }
          : { label: formatDays(rule.days), variant: "watch" as const };
  return {
    id: rule.id,
    direction: rule.direction,
    company: sent ? rule.target_org_name : rule.org_name,
    detail: sent ? `to ${rule.recipient_name ?? "their lead on this job"}` : `${rule.set_by_name ? `set by ${rule.set_by_name} · ` : ""}you can't change this`,
    projectId: rule.project_id,
    project: rule.project_name,
    targetCompanyId: rule.target_org_id,
    kind: rule.request_kind,
    kindLabel: kindLabel(rule.request_kind),
    when: `${formatDays(rule.days)} ${formatHour(rule.send_time)}`,
    channels: [...(rule.via_text ? ["Text"] : []), ...(rule.via_email ? ["Email"] : []), ...(!rule.via_text && !rule.via_email ? ["In app"] : [])],
    textsNotSetUp: sent && textsNotSetUp(rule),
    status: { label: status.label, tone: TONES[status.variant] },
    enabled: rule.enabled,
    recipientUserId: rule.recipient_user_id,
    days: rule.days,
    sendTime: hhmm(rule.send_time),
    viaText: rule.via_text,
    viaEmail: rule.via_email,
    skipIfSubmitted: rule.skip_if_submitted,
    followupTime: rule.followup_time ? hhmm(rule.followup_time) : null,
  };
}

/** The website's Field Report requests page as one answer: both lists, who may be asked and the editor's choices. */
export function requestSetup(rules: RequestRule[], options: RequestOption[], today: number): z.input<typeof RequestSetup> {
  const blank = blankDraft();
  return {
    sent: rules.filter((rule) => rule.direction === "sent").map((rule) => row(rule, today)),
    received: rules.filter((rule) => rule.direction === "received").map((rule) => row(rule, today)),
    targets: options.map((option) => ({
      projectId: option.project_id,
      project: option.project_name,
      companyId: option.target_org_id,
      company: option.target_org_name,
      leadName: option.people.find((person) => person.user_id === option.lead_user_id)?.name ?? null,
      people: option.people.map((person) => ({ userId: person.user_id, name: person.name })),
    })),
    uncovered: optionsWithoutRule(options, rules).map((option) => ({ projectId: option.project_id, project: option.project_name, companyId: option.target_org_id, company: option.target_org_name })),
    kinds: REQUEST_KINDS.map((kind) => ({ value: kind.value, label: kind.label })),
    days: DAY_OPTIONS.map((day) => ({ value: day.value, short: day.short, label: day.label })),
    hours: HOUR_OPTIONS.map((value) => ({ value, label: formatHour(value) })),
    defaults: { kind: blank.request_kind, days: blank.days, sendTime: blank.send_time, viaText: blank.via_text, viaEmail: blank.via_email, skipIfSubmitted: blank.skip_if_submitted, followupTime: blank.followup_time },
  };
}

/** One line of history, in the website's words. */
export function historyText(row: { step: string; outcome: string; recipients: number }): string {
  const step = row.step === "followup" ? "Second request" : "Request";
  if (row.outcome === "skipped_submitted") return `${step} skipped — report already in`;
  if (row.outcome === "no_recipients") return `${step} not sent — nobody set up to receive it`;
  return `${step} sent to ${row.recipients} ${row.recipients === 1 ? "person" : "people"}`;
}
