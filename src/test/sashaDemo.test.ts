import { describe, expect, it } from 'vitest';
import { demosForRole, SASHA_GUIDES } from '@/data/sashaGuides';
import { nextSashaDemoSpeed, sashaDemoRouteDelay, sashaDemoStepDuration } from '@/lib/sashaDemoPlayback';

const roles = ['GC', 'TC', 'FC', 'SUPPLIER'] as const;

describe('Sasha hands-free demos', () => {
  it('lets only practice-project demos act on a page; standard demos point and navigate', () => {
    for (const role of roles) {
      const demos = demosForRole(role);
      expect(demos.length).toBeGreaterThan(0);
      for (const demo of demos) {
        expect(demo.roles).toContain(role);
        expect(demo.steps.every((step) => step.advanceOn !== 'action')).toBe(true);
        if (!demo.practice) expect(demo.steps.every((step) => !step.demoOps?.length)).toBe(true);
        expect(demo.steps.filter((step) => step.demoAutoNavigate).every((step) => step.advanceOn === 'click' && !!step.targetSelector)).toBe(true);
      }
    }
  });

  it('never sends a demo to a stand-in screen', () => {
    for (const guide of SASHA_GUIDES) {
      for (const step of guide.steps) {
        const route = step.route?.('00000000-0000-0000-0000-000000000000') ?? '';
        expect(route).not.toMatch(/test-drive|demo-proj/);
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

  it('keeps the standard order demo non-writing', () => {
    const guide = SASHA_GUIDES.find((candidate) => candidate.id === 'create-work-item')!;
    expect(guide.steps.at(-1)?.advanceOn).toBe('manual');
    expect(guide.steps.at(-1)?.targetSelector).toBe('[data-sasha-target="guided-order-builder"]');
    expect(guide.steps.every((step) => !step.demoOps?.length)).toBe(true);
  });
});

describe('Sasha demo playback timing', () => {
  const step = SASHA_GUIDES.find((guide) => guide.id === 'create-project')!.steps[0];

  it('toggles between supported playback speeds', () => {
    expect(nextSashaDemoSpeed(1)).toBe(1.5);
    expect(nextSashaDemoSpeed(1.5)).toBe(1);
  });

  it('plays faster without collapsing reading or route time', () => {
    expect(sashaDemoStepDuration(step!, 1.5)).toBeLessThan(sashaDemoStepDuration(step!, 1));
    expect(sashaDemoStepDuration(step!, 1.5)).toBeGreaterThanOrEqual(2500);
    expect(sashaDemoRouteDelay(1.5)).toBeLessThan(sashaDemoRouteDelay(1));
    expect(sashaDemoRouteDelay(1.5)).toBeGreaterThan(0);
  });
});

describe('Sasha practice-project change order demo', () => {
  const demo = SASHA_GUIDES.find((guide) => guide.id === 'practice-change-order')!;

  it('acts only as a practice demo and is offered where the practice project exists', () => {
    expect(demo.practice).toBe(true);
    expect(demosForRole('TC').some((candidate) => candidate.id === demo.id)).toBe(true);
    for (const role of ['GC', 'FC', 'SUPPLIER'] as const) {
      expect(demosForRole(role).some((candidate) => candidate.id === demo.id)).toBe(false);
    }
  });

  it('opens inside the project it is given and never on a person\'s own project list', () => {
    expect(demo.requiresProject).toBeFalsy();
    expect(demo.steps[0]!.route?.('practice-id')).toBe('/project/practice-id/change-orders');
    expect(demo.steps.slice(1).every((step) => !step.route)).toBe(true);
  });

  it('prices the sample order at $3,250 and leaves approval to the sample General Contractor', () => {
    const ops = demo.steps.flatMap((step) => step.demoOps ?? []);
    expect(ops).toContainEqual({ do: 'type', target: '[data-sasha-target="labor-flat-amount"]', text: '3250' });
    expect(ops.filter((op) => op.do === 'partner-approve-order')).toHaveLength(1);
    const submitIndex = ops.findIndex((op) => op.do === 'click' && op.target === '[data-sasha-target="order-submit"]');
    const approveIndex = ops.findIndex((op) => op.do === 'partner-approve-order');
    expect(submitIndex).toBeGreaterThan(-1);
    expect(approveIndex).toBeGreaterThan(submitIndex);
  });
});
