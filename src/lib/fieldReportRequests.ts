/** Pure rules and labels for a company's Field Report request setup. */
export type RequestKind = 'daily_report' | 'progress_photos' | 'material_needs';

export const REQUEST_KINDS: { value: RequestKind; label: string }[] = [
  { value: 'daily_report', label: 'Daily Field Report' },
  { value: 'progress_photos', label: 'Progress photos' },
  { value: 'material_needs', label: 'Material needs' },
];

/** ISO weekdays: 1 = Monday … 7 = Sunday. */
export const DAY_OPTIONS = [
  { value: 1, short: 'M', label: 'Mon' },
  { value: 2, short: 'T', label: 'Tue' },
  { value: 3, short: 'W', label: 'Wed' },
  { value: 4, short: 'T', label: 'Thu' },
  { value: 5, short: 'F', label: 'Fri' },
  { value: 6, short: 'S', label: 'Sat' },
  { value: 7, short: 'S', label: 'Sun' },
];

/** Send times are on the hour, 5 AM to 9 PM Mountain. */
export const HOUR_OPTIONS = Array.from({ length: 17 }, (_, i) => `${String(i + 5).padStart(2, '0')}:00`);

export type RequestRule = {
  id: string;
  direction: 'sent' | 'received';
  org_id: string;
  org_name: string;
  project_id: string;
  project_name: string;
  target_org_id: string;
  target_org_name: string;
  recipient_user_id: string | null;
  recipient_name: string | null;
  request_kind: RequestKind;
  days: number[];
  send_time: string;
  via_text: boolean;
  via_email: boolean;
  skip_if_submitted: boolean;
  followup_time: string | null;
  enabled: boolean;
  set_by_name: string | null;
  texts_ready: boolean;
  received_today: boolean;
  asked_today_at: string | null;
};

export type RequestOption = {
  project_id: string;
  project_name: string;
  org_id: string;
  target_org_id: string;
  target_org_name: string;
  lead_user_id: string | null;
  people: { user_id: string; name: string }[];
};

export type RuleDraft = {
  id: string | null;
  project_id: string;
  target_org_id: string;
  recipient_user_id: string | null;
  request_kind: RequestKind;
  days: number[];
  send_time: string;
  via_text: boolean;
  via_email: boolean;
  skip_if_submitted: boolean;
  followup_time: string | null;
  enabled: boolean;
};

export function kindLabel(kind: string) {
  return REQUEST_KINDS.find((k) => k.value === kind)?.label ?? 'Daily Field Report';
}

/** "15:00" → "3:00 PM". */
export function formatHour(hhmm: string | null | undefined) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h)) return '';
  return `${h! % 12 === 0 ? 12 : h! % 12}:${String(m || 0).padStart(2, '0')} ${h! < 12 ? 'AM' : 'PM'}`;
}

/** [1,2,3,4,5] → "Mon–Fri"; scattered days are listed. */
export function formatDays(days: number[]) {
  const sorted = [...new Set(days)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);
  if (!sorted.length) return 'No days';
  if (sorted.length === 7) return 'Every day';
  const name = (d: number) => DAY_OPTIONS[d - 1]!.label;
  const consecutive = sorted.every((d, i) => i === 0 || d === sorted[i - 1]! + 1);
  if (consecutive && sorted.length >= 3) return `${name(sorted[0]!)}–${name(sorted[sorted.length - 1]!)}`;
  return sorted.map(name).join(', ');
}

/** The reason a request cannot be saved, or null when it is complete. */
export function validateRuleDraft(draft: RuleDraft): string | null {
  if (!draft.project_id) return 'Choose a job.';
  if (!draft.target_org_id) return 'Choose the company to ask.';
  if (!draft.days.length) return 'Choose at least one day.';
  if (!draft.send_time) return 'Choose a time.';
  if (draft.followup_time && draft.followup_time <= draft.send_time) return 'The second request must be later than the first.';
  return null;
}

export type RuleStatus = { label: string; variant: 'healthy' | 'watch' | 'neutral' };

/** What the asking company sees today for one request. todayDow is the ISO weekday in Mountain time. */
export function ruleStatus(rule: Pick<RequestRule, 'enabled' | 'received_today' | 'asked_today_at' | 'days' | 'send_time'>, todayDow: number, askedLabel?: string): RuleStatus {
  if (!rule.enabled) return { label: 'Paused', variant: 'neutral' };
  if (rule.received_today) return { label: 'Received today', variant: 'healthy' };
  if (rule.asked_today_at) return { label: askedLabel ? `Asked ${askedLabel}` : 'Asked today', variant: 'watch' };
  if (rule.days.includes(todayDow)) return { label: `Today ${formatHour(rule.send_time)}`, variant: 'neutral' };
  for (let step = 1; step <= 7; step += 1) {
    const day = ((todayDow - 1 + step) % 7) + 1;
    if (rule.days.includes(day)) return { label: `Next: ${DAY_OPTIONS[day - 1]!.label}`, variant: 'neutral' };
  }
  return { label: 'No days', variant: 'neutral' };
}

/** Text is chosen but nobody receiving this request has signed up for texts. */
export function textsNotSetUp(rule: Pick<RequestRule, 'via_text' | 'texts_ready'>) {
  return rule.via_text && !rule.texts_ready;
}

export const REQUEST_TIMEZONE = 'America/Denver';

/** ISO weekday (1–7) for a moment, in the reminder timezone. */
export function mountainDow(now: Date = new Date()) {
  const short = new Intl.DateTimeFormat('en-US', { timeZone: REQUEST_TIMEZONE, weekday: 'short' }).format(now);
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(short) + 1;
}

export function mountainTime(iso: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone: REQUEST_TIMEZONE, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}

/** Jobs and companies the caller hired that have no request yet. */
export function optionsWithoutRule(options: RequestOption[], rules: RequestRule[]) {
  const covered = new Set(rules.filter((r) => r.direction === 'sent').map((r) => `${r.project_id}:${r.target_org_id}`));
  return options.filter((o) => !covered.has(`${o.project_id}:${o.target_org_id}`));
}

export function blankDraft(option?: RequestOption): RuleDraft {
  return {
    id: null,
    project_id: option?.project_id ?? '',
    target_org_id: option?.target_org_id ?? '',
    recipient_user_id: null,
    request_kind: 'daily_report',
    days: [1, 2, 3, 4, 5],
    send_time: '15:00',
    via_text: true,
    via_email: true,
    skip_if_submitted: true,
    followup_time: '17:00',
    enabled: true,
  };
}

export function draftFromRule(rule: RequestRule): RuleDraft {
  return {
    id: rule.id, project_id: rule.project_id, target_org_id: rule.target_org_id, recipient_user_id: rule.recipient_user_id,
    request_kind: rule.request_kind, days: [...rule.days], send_time: rule.send_time, via_text: rule.via_text, via_email: rule.via_email,
    skip_if_submitted: rule.skip_if_submitted, followup_time: rule.followup_time, enabled: rule.enabled,
  };
}
