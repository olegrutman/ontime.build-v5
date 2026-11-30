import { describe, expect, it } from 'vitest';
import { demosForRole, SASHA_GUIDES } from '@/data/sashaGuides';
import { nextSashaDemoSpeed, sashaDemoRouteDelay, sashaDemoStepDuration } from '@/lib/sashaDemoPlayback';

const roles = ['GC', 'TC', 'FC', 'SUPPLIER'] as const;

describe('Sasha hands-free demos', () => {
  it('keeps live-record actions out of standard demos and allows only isolated test-drive actions', () => {
    for (const role of roles) {
      const demos = demosForRole(role);
      expect(demos.length).toBeGreaterThan(0);
      for (const demo of demos) {
        expect(demo.roles).toContain(role);
        expect(demo.steps.filter((step) => step.advanceOn === 'action').every((step) => !!demo.demoWorkspace && !!step.demoAction)).toBe(true);
        expect(demo.steps.filter((step) => step.demoAutoNavigate).every((step) => step.advanceOn === 'click' && !!step.targetSelector)).toBe(true);
      }
    }
  });

  it('keeps Field Report authoring and submission out of autoplay', () => {
    for (const role of roles) {
      expect(demosForRole(role).some((demo) => demo.id === 'submit-field-report' || demo.id === 'crew-first-day')).toBe(false);
    }
  });

  it('offers project creation only to roles with the project setup entry point', () => {
    expect(demosForRole('GC').some((demo) => demo.id === 'create-project')).toBe(true);
    expect(demosForRole('TC').some((demo) => demo.id === 'create-project')).toBe(true);
    expect(demosForRole('FC').some((demo) => demo.id === 'create-project')).toBe(false);
    expect(demosForRole('SUPPLIER').some((demo) => demo.id === 'create-project')).toBe(false);
  });

  it('keeps the standard order demo non-writing and offers a separate complete test drive', () => {
    const guide = SASHA_GUIDES.find((candidate) => candidate.id === 'create-work-item')!;
    expect(guide.steps.at(-1)?.advanceOn).toBe('manual');
    expect(guide.steps.at(-1)?.targetSelector).toBe('[data-sasha-target="guided-order-builder"]');

    const testDrive = SASHA_GUIDES.find((candidate) => candidate.id === 'complete-change-order-test-drive')!;
    expect(testDrive.demoWorkspace).toBe('change-order');
    expect(testDrive.steps.map((step) => step.demoAction).filter(Boolean)).toHaveLength(13);
    expect(testDrive.steps.at(-1)?.targetSelector).toBe('[data-sasha-target="demo-order-finished"]');
    expect(demosForRole('TC').some((demo) => demo.id === testDrive.id)).toBe(true);
    expect(demosForRole('GC').some((demo) => demo.id === testDrive.id)).toBe(true);
    expect(demosForRole('FC').some((demo) => demo.id === testDrive.id)).toBe(true);
    expect(demosForRole('SUPPLIER').some((demo) => demo.id === testDrive.id)).toBe(false);
  });
});

describe('Sasha demo playback timing', () => {
  const step = SASHA_GUIDES.find((guide) => guide.id === 'create-project')!.steps[0];

  it('toggles between supported playback speeds', () => {
    expect(nextSashaDemoSpeed(1)).toBe(1.5);
    expect(nextSashaDemoSpeed(1.5)).toBe(1);
  });

  it('plays faster without collapsing reading or route time', () => {
    expect(sashaDemoStepDuration(step, 1.5)).toBeLessThan(sashaDemoStepDuration(step, 1));
    expect(sashaDemoStepDuration(step, 1.5)).toBeGreaterThanOrEqual(2500);
    expect(sashaDemoRouteDelay(1.5)).toBeLessThan(sashaDemoRouteDelay(1));
    expect(sashaDemoRouteDelay(1.5)).toBeGreaterThan(0);
  });
});

describe('Sasha invoice test drive', () => {
  it('bills 50% of the $3,250 sample order as $1,625 and caps progress at 100%', async () => {
    const { invoiceDemoAmount } = await import('@/pages/SashaInvoiceDemo');
    expect(invoiceDemoAmount('50')).toBe(1625);
    expect(invoiceDemoAmount('150')).toBe(3250);
  });
  it('runs only in the isolated invoice workspace', () => {
    const guide = SASHA_GUIDES.find((g) => g.id === 'complete-invoice-test-drive')!;
    expect(guide.demoWorkspace).toBe('invoice');
    expect(guide.steps.filter((s) => s.advanceOn === 'action').every((s) => !!s.demoAction)).toBe(true);
  });
});

describe('Sasha invoice demo library', () => {
  it('offers the complete invoice test drive instead of the short tour that stops at the invoice button', () => {
    for (const role of ['TC', 'FC'] as const) {
      const ids = demosForRole(role).map((d) => d.id);
      expect(ids).toContain('complete-invoice-test-drive');
      expect(ids).not.toContain('create-invoice');
    }
  });
});

describe('Sasha contract invoice test drive', () => {
  it('bills $30,000 with 10% retainage ($3,000) and $27,000 due', async () => {
    const { contractInvoiceTotals } = await import('@/pages/SashaContractInvoiceDemo');
    expect(contractInvoiceTotals([100, 60, 0, 0])).toEqual({ billed: 30000, retainage: 3000, due: 27000 });
  });
});
