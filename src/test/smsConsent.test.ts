import { describe, expect, it } from 'vitest';
import {
  SMS_DISCLOSURE_TEXT,
  SMS_DISCLOSURE_VERSION,
  normalizeConsentPhone,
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
