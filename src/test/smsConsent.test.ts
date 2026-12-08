import { describe, expect, it } from 'vitest';
import { smsConsentLink } from '@/lib/smsConsent';

describe('public SMS consent', () => {
  it('does not offer subscription without explicit consent', () => {
    expect(smsConsentLink(false)).toBeNull();
  });

  it('uses START and the connected sender only after consent', () => {
    expect(smsConsentLink(true)).toBe('sms:+19704550140?body=START');
  });

  it('removes the subscription link when consent is withdrawn', () => {
    expect(smsConsentLink(true)).not.toBeNull();
    expect(smsConsentLink(false)).toBeNull();
  });
});