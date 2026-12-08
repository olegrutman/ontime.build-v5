import { describe, expect, it } from 'vitest';
import { isRFIBlocking } from '@/hooks/useRFIs';

describe('linked RFI submission eligibility', () => {
  it('keeps an open RFI blocking', () => expect(isRFIBlocking('open')).toBe(true));
  it('allows submission after an answer', () => expect(isRFIBlocking('answered')).toBe(false));
  it('allows submission after closure', () => expect(isRFIBlocking('closed')).toBe(false));
  it('does not treat a void RFI as an answer', () => expect(isRFIBlocking('void')).toBe(true));
  it('does not unblock before the saved status is available', () => expect(isRFIBlocking(undefined)).toBe(true));
});