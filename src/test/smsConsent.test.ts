import { describe, expect, it } from 'vitest';
import {
  SMS_DISCLOSURE_TEXT,
  SMS_DISCLOSURE_VERSION,
  isSmsPromptRoute,
  normalizeConsentPhone,
  shouldShowSmsPrompt,
  validateSmsConsent,
} from '@/lib/smsConsent';

const valid = { fullName: 'Mark Harrison', phone: '(970) 555-0142', consented: true };

describe('public SMS consent form', () => {
  it('cannot be submitted without the consent box checked', () => {
    expect(validateSmsConsent({ ...valid, consented: false }).consented).toBeTruthy();
  });

  it('accepts a name, a valid mobile number and explicit consent', () => {
    expect(validateSmsConsent(valid)).toEqual({});
  });

  it('requires a name and a valid US mobile number', () => {
    const errors = validateSmsConsent({ fullName: ' ', phone: '555-0142', consented: true });
    expect(errors.fullName).toBeTruthy();
    expect(errors.phone).toBeTruthy();
  });

  it('saves numbers in one format', () => {
    expect(normalizeConsentPhone('(970) 555-0142')).toBe('+19705550142');
    expect(normalizeConsentPhone('1-970-555-0142')).toBe('+19705550142');
    expect(normalizeConsentPhone('070 555 0142')).toBeNull();
    expect(normalizeConsentPhone('')).toBeNull();
  });

  it('carries a disclosure version and the required disclosures', () => {
    expect(SMS_DISCLOSURE_VERSION).toMatch(/^[A-Za-z0-9._-]{1,40}$/);
    for (const phrase of ['Message frequency varies', 'Message and data rates may apply', 'STOP', 'HELP']) {
      expect(SMS_DISCLOSURE_TEXT).toContain(phrase);
    }
  });
});

describe('text alert pop-up after sign-in', () => {
  const now = new Date('2026-12-09T20:00:00Z');
  const fresh = { has_consent: false, notify_sms: true, dismissed_at: null, dismiss_count: 0 };

  it('shows at first sign-in when no consent is recorded', () => {
    expect(shouldShowSmsPrompt(fresh, now)).toBe(true);
  });

  it('never shows once consent is recorded or texts are turned off', () => {
    expect(shouldShowSmsPrompt({ ...fresh, has_consent: true }, now)).toBe(false);
    expect(shouldShowSmsPrompt({ ...fresh, notify_sms: false }, now)).toBe(false);
  });

  it('returns once, three days after the first "Not now", then stops', () => {
    const once = { ...fresh, dismiss_count: 1 };
    expect(shouldShowSmsPrompt({ ...once, dismissed_at: '2026-12-08T20:00:00Z' }, now)).toBe(false);
    expect(shouldShowSmsPrompt({ ...once, dismissed_at: '2026-12-06T20:00:00Z' }, now)).toBe(true);
    expect(shouldShowSmsPrompt({ ...fresh, dismiss_count: 2, dismissed_at: '2026-01-01T00:00:00Z' }, now)).toBe(false);
  });

  it('stays off public pages, sign-in and hands-free demos', () => {
    expect(isSmsPromptRoute('/dashboard')).toBe(true);
    expect(isSmsPromptRoute('/project/abc/daily-reports')).toBe(true);
    expect(isSmsPromptRoute('/sms-consent')).toBe(false);
    expect(isSmsPromptRoute('/auth')).toBe(false);
    expect(isSmsPromptRoute('/project/abc/invoices/test-drive')).toBe(false);
  });
});
