import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { paymentActions } from './invoicePayment';

const base = { status: 'APPROVED', paymentSentAt: null, isIssuer: false, isPayer: false };

describe('invoice payment confirmation', () => {
  it('lets the paying company record a payment sent, but not mark the invoice paid', () => {
    const a = paymentActions({ ...base, isPayer: true });
    expect(a.canRecordSent).toBe(true);
    expect(a.canConfirmReceived).toBe(false);
  });

  it('lets the issuing company confirm payment received with or without a payment sent', () => {
    expect(paymentActions({ ...base, isIssuer: true }).canConfirmReceived).toBe(true);
    expect(paymentActions({ ...base, isIssuer: true, paymentSentAt: '2026-12-15T12:00:00Z' }).canConfirmReceived).toBe(true);
    expect(paymentActions({ ...base, isIssuer: true }).canRecordSent).toBe(false);
  });

  it('lets each company correct only its own entry', () => {
    const sent = { ...base, paymentSentAt: '2026-12-15T12:00:00Z' };
    expect(paymentActions({ ...sent, isPayer: true })).toMatchObject({ canCorrectSent: true, canRecordSent: false, canCorrectReceived: false });
    expect(paymentActions({ ...sent, isIssuer: true }).canCorrectSent).toBe(false);
    expect(paymentActions({ ...base, status: 'PAID', isIssuer: true }).canCorrectReceived).toBe(true);
    expect(paymentActions({ ...base, status: 'PAID', isPayer: true }).canCorrectReceived).toBe(false);
  });

  it('offers no payment action before approval', () => {
    for (const status of ['DRAFT', 'SUBMITTED', 'REJECTED', 'VOIDED']) {
      expect(Object.values(paymentActions({ status, paymentSentAt: null, isIssuer: true, isPayer: true })).some(Boolean)).toBe(false);
    }
  });
});
