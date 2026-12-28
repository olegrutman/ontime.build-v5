/** Shared rules for the running-order (T&M / Not to exceed) workspace. */

export type TMWorkStatus = 'not_started' | 'in_progress' | 'completed';
export type TMEntryReview = 'not_submitted' | 'waiting' | 'accepted' | 'sent_back';
export type TMAgreement = 'crew' | 'upstream';

export const TM_WORK_STATUS_LABEL: Record<TMWorkStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
};

export const TM_REVIEW_LABEL: Record<TMEntryReview, string> = {
  not_submitted: 'Not submitted',
  waiting: 'Waiting for review',
  accepted: 'Accepted',
  sent_back: 'Sent back',
};

/** Work progress is separate from pricing approval: it follows logged work and the explicit completion. */
export function tmWorkStatus(completedAt: string | null | undefined, hasLoggedWork: boolean): TMWorkStatus {
  if (completedAt) return 'completed';
  return hasLoggedWork ? 'in_progress' : 'not_started';
}

interface ReviewContext {
  agreement: TMAgreement;
  orderStatus: string | null | undefined;
  /** Crew agreement only: the crew's entries have been handed to its hiring company. */
  crewSent?: boolean | undefined;
  /** Crew agreement only: when the crew last sent its pricing while newer entries are still unsent. */
  sentThrough?: string | null | undefined;
}

/**
 * Saving an entry never submits it and submitting never accepts it.
 * Crew entries follow the hiring company's per-entry decision; the upstream
 * agreement follows the order's own submission and approval.
 */
export function tmEntryReview(
  entry: { crew_review_status?: string | null | undefined; created_at?: string | null | undefined },
  { agreement, orderStatus, crewSent = false, sentThrough = null }: ReviewContext,
): TMEntryReview {
  const authorized = orderStatus === 'approved' || orderStatus === 'contracted';
  if (agreement === 'crew') {
    if (entry.crew_review_status === 'approved') return 'accepted';
    if (entry.crew_review_status === 'rejected') return 'sent_back';
    // Entries from before crew review existed count as accepted only once the order is authorized.
    if (entry.crew_review_status == null && authorized) return 'accepted';
    // A daily entry added after the last send is an unsent update, not something already waiting for review.
    if (crewSent && sentThrough && entry.created_at && Date.parse(entry.created_at) > Date.parse(sentThrough)) return 'not_submitted';
    return crewSent ? 'waiting' : 'not_submitted';
  }
  if (authorized) return 'accepted';
  if (orderStatus === 'submitted') return 'waiting';
  if (orderStatus === 'rejected') return 'sent_back';
  return 'not_submitted';
}

export interface TMRow {
  date: string;
  hours: number;
  amount: number;
  crewSize: number | null;
  review: TMEntryReview;
}

export interface TMSummary {
  labor: number;
  hours: number;
  accepted: number;
  waiting: number;
  notSubmitted: number;
  notSubmittedCount: number;
  notSubmittedHours: number;
  /** First and last date of the entries that are not submitted yet. */
  notSubmittedFrom: string | null;
  notSubmittedTo: string | null;
  workdays: number;
  workers: number | null;
}

const cents = (value: number) => Math.round(value * 100) / 100;

export function tmSummary(rows: readonly TMRow[]): TMSummary {
  const sum = (list: readonly TMRow[], key: 'amount' | 'hours') => cents(list.reduce((total, row) => total + (Number(row[key]) || 0), 0));
  const by = (review: TMEntryReview) => rows.filter(row => row.review === review);
  const open = by('not_submitted');
  const openDates = open.map(row => row.date).filter(Boolean).sort();
  const sizes = rows.map(row => Number(row.crewSize) || 0).filter(size => size > 0);
  return {
    labor: sum(rows, 'amount'),
    hours: sum(rows, 'hours'),
    accepted: sum(by('accepted'), 'amount'),
    waiting: sum(by('waiting'), 'amount'),
    notSubmitted: sum(open, 'amount'),
    notSubmittedCount: open.length,
    notSubmittedHours: sum(open, 'hours'),
    notSubmittedFrom: openDates[0] ?? null,
    notSubmittedTo: openDates[openDates.length - 1] ?? null,
    workdays: new Set(rows.filter(row => row.hours > 0).map(row => row.date)).size,
    workers: sizes.length ? Math.max(...sizes) : null,
  };
}

/** One shared hourly rate, or null when entries use different rates or lump sums. */
export function tmUniformRate(entries: readonly { pricing_mode?: string | null | undefined; hourly_rate?: number | null | undefined }[]): number | null {
  if (entries.length === 0 || entries.some(entry => entry.pricing_mode !== 'hourly')) return null;
  const rates = new Set(entries.map(entry => Number(entry.hourly_rate ?? 0)));
  return rates.size === 1 ? [...rates][0]! : null;
}

/** Calendar dates are plain days: never shift them through a time zone. */
export function tmDateLabel(date: string | null | undefined, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }): string {
  if (!date) return '';
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return '';
  return new Date(year, month - 1, day).toLocaleDateString('en-US', options);
}

export function tmWorkDatesError(start: string | null, finish: string | null): string | null {
  return start && finish && finish < start ? 'The estimated finish cannot be before the start date.' : null;
}
