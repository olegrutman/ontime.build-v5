import { fixedWorkStatus } from '@/lib/fixedWork';
import { TM_WORK_STATUS_LABEL, tmWorkStatus, type TMWorkStatus } from '@/lib/tmWorkspace';

export interface OrderWorkProgress {
  /** "Not started", "In progress" or "Completed": the same words the order's page uses. */
  label: string;
  /** 0 not started, 1 in progress, 2 completed. */
  step: number;
  /** Scope items marked completed, out of those not rejected. */
  done: number;
  total: number;
}

const STEP: Record<TMWorkStatus, number> = { not_started: 0, in_progress: 1, completed: 2 };

/**
 * How far an order's work has come, separate from whether its price is approved: a fixed-price order follows its
 * start and completion marks, any other order counts as under way once something is logged on it.
 */
export function orderWorkProgress(order: {
  pricingType: string | null | undefined;
  completedAt: string | null | undefined;
  workStartedAt: string | null | undefined;
  hasLoggedWork: boolean;
  items: { approval_status?: string | null | undefined; completed_at?: string | null | undefined }[];
}): OrderWorkProgress {
  const status =
    order.pricingType === 'fixed'
      ? fixedWorkStatus({ completed_at: order.completedAt ?? null, work_started_at: order.workStartedAt ?? null } as Parameters<typeof fixedWorkStatus>[0])
      : tmWorkStatus(order.completedAt, order.hasLoggedWork);
  const active = order.items.filter((item) => item.approval_status !== 'rejected');
  return { label: TM_WORK_STATUS_LABEL[status], step: STEP[status], done: active.filter((item) => !!item.completed_at).length, total: active.length };
}
