import { invoiceDetailHref } from '@/lib/invoiceNavigation';
import type { RecentDoc } from '@/hooks/useDashboardData';

interface AttentionItem {
  id: string;
  type: 'invoice' | 'invite' | 'sent_invite';
  title: string;
  projectName: string;
  projectId: string;
}

export interface NextAction {
  label: string;
  href: string;
  tone: 'urgent' | 'normal' | 'neutral';
  orderReview?: 'required' | 'waiting' | undefined;
}

/** Only a saved submission to the viewer's company requires its review. */
export function projectOrderReview(doc: RecentDoc): NextAction['orderReview'] {
  if (doc.type !== 'change_order' || doc.status !== 'submitted' || !doc.viewerOrgId) return undefined;
  if (doc.orderOrgId === doc.viewerOrgId) return doc.assignedOrgId && doc.assignedOrgId !== doc.viewerOrgId ? 'waiting' : undefined;
  // A forwarded crew-origin order is still waiting on the hiring company, not reviewing upstream pricing.
  if (doc.originatingOrgId === doc.viewerOrgId) return 'waiting';
  if (doc.assignedOrgId === doc.viewerOrgId) return 'required';
  return undefined;
}

/**
 * Resolve the highest-priority next action for a given project from existing
 * recentDocs + attentionItems already loaded by the dashboard.
 *
 * Priority order:
 *   1. Attention item belonging to this project (invoice awaiting approval, sent invite)
 *   2. Submitted order requiring this company's review
 *   3. Submitted invoice on this project
 *   4. Submitted order waiting on another company; otherwise "View project"
 */
export function resolveProjectNextAction(
  projectId: string,
  recentDocs: RecentDoc[],
  attentionItems: AttentionItem[],
): NextAction {
  const att = attentionItems.find((a) => a.projectId === projectId);
  if (att) {
    if (att.type === 'invoice') {
      return { label: `Approve ${truncate(att.title, 22)}`, href: invoiceDetailHref(projectId, att.id), tone: 'urgent' };
    }
    if (att.type === 'sent_invite') {
      return { label: 'Chase pending invite', href: `/project/${projectId}`, tone: 'normal' };
    }
  }

  const orders = recentDocs.filter(d => d.projectId === projectId && d.type === 'change_order');
  const review = orders.find(d => projectOrderReview(d) === 'required');
  if (review) {
    return { label: `Review required — ${review.title}`, href: `/project/${projectId}/change-orders/${review.id}`, tone: 'normal', orderReview: 'required' };
  }

  const submittedInvoice = recentDocs.find(
    (d) => d.projectId === projectId && d.type === 'invoice' && d.status === 'SUBMITTED',
  );
  if (submittedInvoice) {
    return { label: `Invoice ${truncate(submittedInvoice.title, 22)}`, href: invoiceDetailHref(projectId, submittedInvoice.id), tone: 'normal' };
  }

  const waiting = orders.find(d => projectOrderReview(d) === 'waiting');
  if (waiting) {
    return { label: `Waiting for ${waiting.reviewerName || 'the reviewing company'} — ${waiting.title}`, href: `/project/${projectId}/change-orders/${waiting.id}`, tone: 'neutral', orderReview: 'waiting' };
  }

  return { label: 'View project', href: `/project/${projectId}`, tone: 'neutral' };
}

function truncate(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
