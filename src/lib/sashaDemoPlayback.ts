import type { SashaGuideStep } from '@/types/sashaGuide';

export const SASHA_DEMO_SPEEDS = [1, 1.5] as const;

export function nextSashaDemoSpeed(speed: number): number {
  const index = SASHA_DEMO_SPEEDS.indexOf(speed as (typeof SASHA_DEMO_SPEEDS)[number]);
  return SASHA_DEMO_SPEEDS[(index + 1 + SASHA_DEMO_SPEEDS.length) % SASHA_DEMO_SPEEDS.length]!;
}

/** Leave enough time to read the callout after the target finishes scrolling. */
export function sashaDemoStepDuration(step: SashaGuideStep, speed: number): number {
  const words = `${step.title} ${step.instruction}`.trim().split(/\s+/).length;
  const readingTime = Math.min(7600, Math.max(4400, 2500 + words * 105));
  return Math.round(readingTime / Math.max(0.5, speed));
}

export function sashaDemoRouteDelay(speed: number): number {
  return Math.round(2400 / Math.max(0.5, speed));
}
