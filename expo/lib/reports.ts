import type { GetReportOutput } from "./api.gen";

export type Report = GetReportOutput;
export type ReportFigures = NonNullable<Report["views"]>["billed"];
export type ReportKpi = ReportFigures["kpis"][number];
export type ReportProjectCard = ReportFigures["projects"][number];

/** How one report is being read: its period and scope, and the two switches that only change how it is worded. */
export interface ReportQuery {
  start: string;
  end: string;
  basis: "billed" | "cash";
  pending: boolean;
  projectId?: string;
}

/** The figures for the chosen basis and pending setting; the report carries all four, so switching reads nothing new. */
export function reportFigures(report: Report | null, query: Pick<ReportQuery, "basis" | "pending"> | null): ReportFigures | null {
  if (!report?.views || !query) return null;
  if (query.basis === "cash") return query.pending ? report.views.cashPending : report.views.cash;
  return query.pending ? report.views.billedPending : report.views.billed;
}

/** What is fetched and kept: one report per company or project and period, whatever the switches say. */
export function fetchKey(query: Pick<ReportQuery, "start" | "end" | "projectId">): string {
  return [query.projectId ?? "company", query.start, query.end].join("|");
}

const pad = (n: number) => String(n).padStart(2, "0");
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const PERIOD_PROBLEM = "Choose valid start and end dates, in order, no more than ten years apart.";
export const AMOUNT_PROBLEM = "Enter nonnegative dollar amounts with up to two decimal places.";
export const FIRST_YEAR = 1900;
export const LAST_YEAR = 2200;

export function yearRange(year: number): { start: string; end: string } {
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

/** The calendar year a period covers exactly, or null for any other range. */
export function wholeYear(start: string, end: string): number | null {
  const year = Number(start.slice(0, 4));
  return start === `${year}-01-01` && end === `${year}-12-31` ? year : null;
}

/** The phone's own calendar day as yyyy-mm-dd. */
export function isoDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Noon on a saved day, so a time-zone shift never lands on the day before. */
export function dayDate(day: string): Date {
  const [year = 2000, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date, 12);
}

function realDay(day: string): boolean {
  if (!DAY.test(day)) return false;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

/** The website's rule for a reporting period: real days, in order, at most ten years apart. */
export function periodProblem(start: string, end: string): string | null {
  if (!realDay(start) || !realDay(end) || end < start) return PERIOD_PROBLEM;
  return (Date.parse(end) - Date.parse(start)) / 86_400_000 <= 3660 ? null : PERIOD_PROBLEM;
}

export function reportKey(query: ReportQuery): string {
  return [query.projectId ?? "company", query.start, query.end, query.basis, query.pending ? "1" : "0"].join("|");
}

/** The query a key was made from; null for anything else, such as a link someone edited. */
export function parseReportKey(key: string | undefined): ReportQuery | null {
  const [scope, start, end, basis, pending, extra] = (key ?? "").split("|");
  if (!scope || !start || !end || extra !== undefined) return null;
  if ((basis !== "billed" && basis !== "cash") || (pending !== "0" && pending !== "1") || periodProblem(start, end)) return null;
  if (scope !== "company" && !/^[0-9a-f-]{36}$/i.test(scope)) return null;
  return { start, end, basis, pending: pending === "1", ...(scope === "company" ? {} : { projectId: scope }) };
}

const kept = new Map<string, { report: Report; at: number }>();
const underway = new Map<string, Promise<Report>>();
let generation = 0;
export function reportGeneration(): number {
  return generation;
}

/** Share reads until a save invalidates them; an older answer must never replace the saved forecast. */
export function fetchCurrentReport(key: string, ask: () => Promise<Report>): Promise<Report> {
  const running = underway.get(key);
  if (running) return running;
  const started = generation;
  const request = Promise.resolve().then(ask).then(
    (report) => {
      if (started !== generation) return reportIsFresh(key) ? recallReport(key)! : fetchCurrentReport(key, ask);
      keepReport(key, report);
      return report;
    },
    (error: unknown) => {
      if (started !== generation) return reportIsFresh(key) ? recallReport(key)! : fetchCurrentReport(key, ask);
      throw error;
    },
  ).finally(() => {
    if (underway.get(key) === request) underway.delete(key);
  });
  underway.set(key, request);
  return request;
}
/** How long a report on screen counts as current; the website keeps one for the same half minute. */
export const REPORT_FRESH_MS = 30_000;
/** The reports already on screen in this session, so switching Billed / Cash back, or opening a breakdown, shows at once. */
export function keepReport(key: string, report: Report, now: number = Date.now()): void {
  kept.set(key, { report, at: now });
}
export function recallReport(key: string | null): Report | null {
  return key ? (kept.get(key)?.report ?? null) : null;
}
/** True while a kept report is recent enough that asking again would only repeat a slow calculation. */
export function reportIsFresh(key: string, now: number = Date.now()): boolean {
  const hit = kept.get(key);
  return !!hit && now - hit.at < REPORT_FRESH_MS;
}
/** The pause before the one second try. */
export const REPORT_RETRY_MS = 1_500;
/** A report is asked for a second time only when the server itself failed; a refusal or a missing connection is final. */
export function shouldRetryReport(status: number | null, unavailable: boolean): boolean {
  return !unavailable && status !== null && status >= 500;
}
/** After a save every kept report may be out of date. */
export function forgetReports(): void {
  generation += 1;
  kept.clear();
  underway.clear();
}

/** A bar's height in a chart `full` points tall: nothing for zero, and never too thin to see for a real amount. */
export function barSize(value: number, max: number, full: number): number {
  if (!(value > 0) || !(max > 0)) return 0;
  return Math.max(2, Math.round((Math.min(value, max) / max) * full));
}

const AMOUNT = /^\d+(\.\d{1,2})?$/;
/** What is wrong with typed finishing costs, before anything is sent; the pending amount may be left empty. */
export function costProblem(cost: string, pendingCost: string): string | null {
  const ok = (text: string) => AMOUNT.test(text) && Number(text) < 1_000_000_000_000;
  return ok(cost.trim()) && (pendingCost.trim() === "" || ok(pendingCost.trim())) ? null : AMOUNT_PROBLEM;
}

/** "$1.2M", "$45K", "$950" for the chart's scale. */
export function scaleLabel(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${Math.round(value / 1_000)}K`;
  return `$${Math.round(value)}`;
}
