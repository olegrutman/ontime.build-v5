import { describe, expect, it } from 'vitest';
import { nteWarningCopy, nteWarningLevel } from '@/lib/nteWarning';

describe('Not-to-exceed usage warnings', () => {
  it('stays quiet below 80% of the approved maximum', () => {
    expect(nteWarningLevel(7999.99, 10000)).toBe(0);
    expect(nteWarningLevel(500, null)).toBe(0);
    expect(nteWarningLevel(500, 0)).toBe(0);
  });

  it('warns at 80% and again at 95%', () => {
    expect(nteWarningLevel(8000, 10000)).toBe(80);
    expect(nteWarningLevel(9499.99, 10000)).toBe(80);
    expect(nteWarningLevel(9500, 10000)).toBe(95);
    expect(nteWarningLevel(9999.99, 10000)).toBe(95);
  });

  it('reports the maximum as reached at 100%', () => {
    expect(nteWarningLevel(10000, 10000)).toBe(100);
    expect(nteWarningLevel(10250, 10000)).toBe(100);
  });

  it('says how much is left and who should act', () => {
    expect(nteWarningCopy(0, 100, 10000)).toBeNull();
    const worker = nteWarningCopy(95, 9600, 10000, { canRequest: true })!;
    expect(worker.title).toBe('95% of the approved maximum used');
    expect(worker.body).toContain('$400.00 left');
    expect(worker.body).toContain('Request an increase');
    expect(nteWarningCopy(80, 8000, 10000, { canRequest: false })!.body).not.toContain('Request an increase');
    expect(nteWarningCopy(95, 9600, 10000, { canRequest: true, pendingIncrease: true })!.body).toContain('waiting for a decision');
  });
});
