import { describe, it, expect } from 'vitest';
import {
  SMS_ALERT_TYPES,
  SMS_MAX_LENGTH,
  buildAlertSms,
  buildSmsRequestBody,
  channelAllowed,
  normalizeUsPhone,
  smsEligibility,
} from '../../supabase/functions/_shared/sms';

describe('alert text messages', () => {
  it('routes texts through the verified Ontime Messaging Service, never From alone', () => {
    const request = buildSmsRequestBody('+13036691140', 'OnTime Build test');
    expect(request.get('MessagingServiceSid')).toBe('MG9bb742c815aa7f815ce07056eceebae4');
    expect(request.has('From')).toBe(false);
    expect(request.get('To')).toBe('+13036691140');
    expect(request.get('Body')).toBe('OnTime Build test');
  });

  it('only Field Report reminders go out as texts', () => {
    expect([...SMS_ALERT_TYPES]).toEqual(['FIELD_REPORT_REMINDER']);
  });

  it('normalizes US numbers and rejects anything else', () => {
    expect(normalizeUsPhone('(970)455-0140')).toBe('+19704550140');
    expect(normalizeUsPhone('1 970 455 0140')).toBe('+19704550140');
    expect(normalizeUsPhone('+19704550140')).toBe('+19704550140');
    expect(normalizeUsPhone('455-0140')).toBeNull();
    expect(normalizeUsPhone('(070)455-0140')).toBeNull();
    expect(normalizeUsPhone('')).toBeNull();
    expect(normalizeUsPhone(null)).toBeNull();
  });

  it('never treats a saved mobile number or enabled setting as consent', () => {
    expect(smsEligibility({ notify_sms: false, category: true }, '(970)455-0140', true)).toEqual({
      send: false,
      reason: 'sms_turned_off',
    });
    expect(smsEligibility({ notify_sms: true, category: true }, '(970)455-0140', false)).toEqual({
      send: false,
      reason: 'no_recorded_consent',
    });
    expect(smsEligibility(null, '(970)455-0140', false)).toEqual({
      send: false,
      reason: 'no_recorded_consent',
    });
  });

  it('sends only after affirmative consent for the current number', () => {
    expect(smsEligibility({ notify_sms: true, category: true }, '(970)455-0140', true)).toEqual({
      send: true,
      to: '+19704550140',
    });
    expect(smsEligibility(null, '(970)455-0140', true)).toEqual({
      send: true,
      to: '+19704550140',
    });
  });

  it('respects the Field Report reminder switch', () => {
    expect(smsEligibility({ notify_sms: true, category: false }, '(970)455-0140', true)).toEqual({
      send: false,
      reason: 'category_disabled',
    });
  });

  it('needs a valid mobile number even after consent', () => {
    expect(smsEligibility({ notify_sms: true, category: true }, '12345', true)).toEqual({
      send: false,
      reason: 'no_valid_phone',
    });
  });

  it('keeps the link and STOP wording, with no prices, inside the length limit', () => {
    const url = 'https://ontime.build/project/766989ad-4051-4547-bb47-4ed865ef6e9a/daily-reports';
    const short = buildAlertSms("IMIS, LLC requested today's Field Report", url);
    expect(short).toBe(
      `Ontime.Build: IMIS, LLC requested today's Field Report ${url}\nReply STOP to opt out.`,
    );
    const long = buildAlertSms('x'.repeat(600), url);
    expect(long.length).toBeLessThanOrEqual(SMS_MAX_LENGTH);
    expect(long).toContain(url);
    expect(long.endsWith('Reply STOP to opt out.')).toBe(true);
  });

  it('honors the channels a scheduled request chose and leaves other alerts open', () => {
    expect(channelAllowed(null, 'sms')).toBe(true);
    expect(channelAllowed(undefined, 'email')).toBe(true);
    expect(channelAllowed(['email'], 'sms')).toBe(false);
    expect(channelAllowed(['email'], 'email')).toBe(true);
    expect(channelAllowed([], 'email')).toBe(false);
  });
});
