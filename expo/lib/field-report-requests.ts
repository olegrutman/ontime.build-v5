import type { GetFieldReportRequestsOutput, SaveFieldReportRequestInput } from "./api.gen";

type Setup = GetFieldReportRequestsOutput;
export type RequestRow = Setup["sent"][number];
export type RequestDraft = Omit<SaveFieldReportRequestInput, "kind"> & { kind: string };
export type RequestTab = "sent" | "received" | "history";

const KINDS = ["daily_report", "progress_photos", "material_needs"] as const;

/** The first tab: a company with nobody to ask but requests made of it opens on what it receives, as the website does. */
export function startTab(setup: Pick<Setup, "targets" | "received">): RequestTab {
  return !setup.targets.length && setup.received.length ? "received" : "sent";
}

/** A new request with the website's starting values; one job with one hired company is already chosen. */
export function newDraft(setup: Pick<Setup, "targets" | "defaults">, preset?: { projectId?: string | undefined; companyId?: string | undefined }): RequestDraft {
  const chosen = setup.targets.find((target) => target.projectId === preset?.projectId && target.companyId === preset?.companyId) ?? (setup.targets.length === 1 ? setup.targets[0] : undefined);
  return {
    id: null,
    projectId: chosen?.projectId ?? "",
    targetCompanyId: chosen?.companyId ?? "",
    recipientUserId: null,
    kind: setup.defaults.kind,
    days: [...setup.defaults.days],
    sendTime: setup.defaults.sendTime,
    viaText: setup.defaults.viaText,
    viaEmail: setup.defaults.viaEmail,
    skipIfSubmitted: setup.defaults.skipIfSubmitted,
    followupTime: setup.defaults.followupTime,
    enabled: true,
  };
}

export function draftFromRow(row: RequestRow): RequestDraft {
  return {
    id: row.id,
    projectId: row.projectId,
    targetCompanyId: row.targetCompanyId,
    recipientUserId: row.recipientUserId,
    kind: row.kind,
    days: [...row.days],
    sendTime: row.sendTime,
    viaText: row.viaText,
    viaEmail: row.viaEmail,
    skipIfSubmitted: row.skipIfSubmitted,
    followupTime: row.followupTime,
    enabled: row.enabled,
  };
}

/** Jobs the company may ask on, by name. */
export function jobsOf(targets: Setup["targets"]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const target of targets) seen.set(target.projectId, target.project);
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Choosing a job also chooses its company when there is only one, and forgets the person picked for another job. */
export function pickJob(draft: RequestDraft, targets: Setup["targets"], projectId: string): RequestDraft {
  const companies = targets.filter((target) => target.projectId === projectId);
  return { ...draft, projectId, targetCompanyId: companies.length === 1 ? (companies[0]?.companyId ?? "") : "", recipientUserId: null };
}

export function toggleDay(days: number[], day: number): number[] {
  return days.includes(day) ? days.filter((value) => value !== day) : [...days, day].sort((a, b) => a - b);
}

/** A second request must come later than the first, so moving the first past it drops it. */
export function withSendTime(draft: RequestDraft, sendTime: string): RequestDraft {
  return { ...draft, sendTime, followupTime: draft.followupTime && draft.followupTime <= sendTime ? null : draft.followupTime };
}

/** The hour before or after, staying inside the hours offered; null at either end. */
export function stepHour(hours: readonly { value: string }[], current: string, by: 1 | -1, after?: string): string | null {
  const allowed = after ? hours.filter((hour) => hour.value > after) : hours;
  const index = allowed.findIndex((hour) => hour.value === current);
  return allowed[index + by]?.value ?? null;
}

/** The first hour a second request may go out, or null when the first already uses the last hour. */
export function firstLaterHour(hours: readonly { value: string }[], sendTime: string): string | null {
  return hours.find((hour) => hour.value > sendTime)?.value ?? null;
}

/** Why the request cannot be saved yet, in the website's words. */
export function draftProblem(draft: RequestDraft): string | null {
  if (!draft.projectId) return "Choose a job.";
  if (!draft.targetCompanyId) return "Choose the company to ask.";
  if (!draft.days.length) return "Choose at least one day.";
  if (!draft.sendTime) return "Choose a time.";
  if (draft.followupTime && draft.followupTime <= draft.sendTime) return "The second request must be later than the first.";
  return null;
}

/** The draft as the server takes it; a kind this build doesn't know is never sent. */
export function saveInput(draft: RequestDraft): SaveFieldReportRequestInput | null {
  const kind = KINDS.find((value) => value === draft.kind);
  return kind ? { ...draft, kind } : null;
}
