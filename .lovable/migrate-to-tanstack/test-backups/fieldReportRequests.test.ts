import { describe, it, expect } from 'vitest';
import { blankDraft, formatDays, formatHour, optionsWithoutRule, ruleStatus, textsNotSetUp, validateRuleDraft, HOUR_OPTIONS } from '@/lib/fieldReportRequests';

const base = { enabled: true, received_today: false, asked_today_at: null, days: [1, 2, 3, 4, 5], send_time: '15:00' };

describe('Field Report request setup', () => {
  it('offers send times on the hour only', () => {
    expect(HOUR_OPTIONS.every((t) => t.endsWith(':00'))).toBe(true);
    expect(formatHour('15:00')).toBe('3:00 PM');
    expect(formatHour('12:00')).toBe('12:00 PM');
    expect(formatHour('05:00')).toBe('5:00 AM');
  });

  it('describes the chosen days', () => {
    expect(formatDays([1, 2, 3, 4, 5])).toBe('Mon–Fri');
    expect(formatDays([5])).toBe('Fri');
    expect(formatDays([1, 3, 5])).toBe('Mon, Wed, Fri');
    expect(formatDays([1, 2, 3, 4, 5, 6, 7])).toBe('Every day');
  });

  it('needs a job, a company, a day, and a second request later than the first', () => {
    const option = { project_id: 'p', project_name: 'Job', org_id: 'me', target_org_id: 't', target_org_name: 'Crew', lead_user_id: null, people: [] };
    expect(validateRuleDraft(blankDraft())).toBe('Choose a job.');
    expect(validateRuleDraft(blankDraft(option))).toBeNull();
    expect(validateRuleDraft({ ...blankDraft(option), days: [] })).toBe('Choose at least one day.');
    expect(validateRuleDraft({ ...blankDraft(option), send_time: '16:00', followup_time: '16:00' })).toBe('The second request must be later than the first.');
    expect(validateRuleDraft({ ...blankDraft(option), followup_time: null })).toBeNull();
  });

  it('shows received before asked, and paused before both', () => {
    expect(ruleStatus({ ...base, received_today: true, asked_today_at: 'x' }, 4).label).toBe('Received today');
    expect(ruleStatus({ ...base, asked_today_at: 'x' }, 4, '3:02 PM').label).toBe('Asked 3:02 PM');
    expect(ruleStatus({ ...base, enabled: false, received_today: true }, 4).label).toBe('Paused');
    expect(ruleStatus(base, 4).label).toBe('Today 3:00 PM');
    expect(ruleStatus(base, 6).label).toBe('Next: Mon');
    expect(ruleStatus({ ...base, days: [5] }, 1).label).toBe('Next: Fri');
  });

  it('flags texts only when text is chosen and nobody receiving it signed up', () => {
    expect(textsNotSetUp({ via_text: true, texts_ready: false })).toBe(true);
    expect(textsNotSetUp({ via_text: true, texts_ready: true })).toBe(false);
    expect(textsNotSetUp({ via_text: false, texts_ready: false })).toBe(false);
  });

  it('lists hired companies that have no request yet', () => {
    const options = [
      { project_id: 'p1', project_name: 'A', org_id: 'me', target_org_id: 't', target_org_name: 'Crew', lead_user_id: null, people: [] },
      { project_id: 'p2', project_name: 'B', org_id: 'me', target_org_id: 't', target_org_name: 'Crew', lead_user_id: null, people: [] },
    ];
    const rules = [{ direction: 'sent', project_id: 'p1', target_org_id: 't' }, { direction: 'received', project_id: 'p2', target_org_id: 't' }] as any;
    expect(optionsWithoutRule(options, rules).map((o) => o.project_id)).toEqual(['p2']);
  });
});
