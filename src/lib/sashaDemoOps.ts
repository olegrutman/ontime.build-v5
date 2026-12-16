import { findVisibleGuideTarget } from '@/lib/sashaGuideDom';
import type { SashaDemoOp } from '@/types/sashaGuide';

export interface SashaDemoOpContext {
  isCancelled: () => boolean;
  speed: number;
  /** The sample partner company's approval, available only inside the practice project. */
  partnerApproveOrder: () => Promise<boolean>;
}

/** 'cancelled' always means the op did not act, so it is safe to run again on resume. */
export type SashaDemoOpResult = 'done' | 'cancelled' | 'failed';

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export function sashaOpTarget(op: SashaDemoOp): string | null {
  return 'target' in op ? op.target : null;
}

async function waitForTarget(selector: string, isCancelled: () => boolean, timeoutMs: number): Promise<HTMLElement | null> {
  const started = Date.now();
  while (!isCancelled()) {
    const element = findVisibleGuideTarget(selector);
    if (element && !(element as HTMLButtonElement).disabled) return element;
    if (Date.now() - started > timeoutMs) return null;
    await sleep(150);
  }
  return null;
}

/** Writes through React's own value tracking so the page's normal change handler runs. */
export function setSashaFieldValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

export async function runSashaDemoOp(op: SashaDemoOp, context: SashaDemoOpContext): Promise<SashaDemoOpResult> {
  const { isCancelled, speed } = context;
  const pace = (ms: number) => sleep(Math.round(ms / Math.max(0.5, speed)));

  if (op.do === 'pause') {
    await pace(op.ms);
    return 'done';
  }
  if (op.do === 'partner-approve-order') {
    if (isCancelled()) return 'cancelled';
    return (await context.partnerApproveOrder()) ? 'done' : 'failed';
  }

  const element = await waitForTarget(op.target, isCancelled, 25_000);
  if (!element) return isCancelled() ? 'cancelled' : 'failed';
  if (op.do === 'waitFor') return 'done';

  element.scrollIntoView({ block: 'center', behavior: 'smooth' });
  await pace(900);
  if (isCancelled()) return 'cancelled';

  if (op.do === 'click') {
    element.click();
    return 'done';
  }

  // Typing is one visible action: once it starts it finishes, so a pause never leaves half a value.
  const field = element as HTMLInputElement | HTMLTextAreaElement;
  field.focus();
  for (let index = 1; index <= op.text.length; index += 1) {
    setSashaFieldValue(field, op.text.slice(0, index));
    await sleep(Math.round(26 / Math.max(0.5, speed)));
  }
  return 'done';
}
