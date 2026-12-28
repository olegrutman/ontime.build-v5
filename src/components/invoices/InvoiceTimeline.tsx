import { useEffect, useState } from 'react';
import { format, differenceInDays } from 'date-fns';
import { FileText, Send, CheckCircle2, DollarSign, XCircle, Ban, Circle, Undo2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Invoice } from '@/types/invoice';
import { cn } from '@/lib/utils';
import { fetchPaymentEvents, InvoicePaymentEvent, PAYMENT_EVENT_LABEL } from '@/lib/invoicePayment';

interface Step {
  key: string;
  label: string;
  at: string | null;
  by?: string | null | undefined;
  company?: string | null | undefined;
  icon: typeof FileText;
  tone: string;
  note?: string | null | undefined;
  pendingLabel?: string | undefined;
}

/** Compact one-line milestone summary used by list rows/cards. */
export function invoiceMilestoneSummary(invoice: Invoice): string {
  const f = (d: string) => format(new Date(d), 'MMM d');
  if (invoice.voided_at) return `Voided ${f(invoice.voided_at)}`;
  if (invoice.paid_at) {
    const ref = invoice.submitted_at || invoice.created_at;
    const days = differenceInDays(new Date(invoice.paid_at), new Date(ref));
    return `Paid ${f(invoice.paid_at)}${days >= 0 ? ` · ${days}d to pay` : ''}`;
  }
  if (invoice.status === 'REJECTED' && invoice.rejected_at) return `Rejected ${f(invoice.rejected_at)}`;
  if (invoice.status === 'APPROVED' && invoice.payment_sent_at) {
    return `Payment sent ${f(invoice.payment_sent_at)} · awaiting confirmation`;
  }
  if (invoice.approved_at) {
    const days = differenceInDays(new Date(), new Date(invoice.approved_at));
    return `Approved ${f(invoice.approved_at)} · awaiting payment ${days}d`;
  }
  if (invoice.submitted_at) {
    const days = differenceInDays(new Date(), new Date(invoice.submitted_at));
    return `Submitted ${f(invoice.submitted_at)} · pending ${days}d`;
  }
  return `Draft created ${f(invoice.created_at)}`;
}

/** "Paid in N days" / "Outstanding N days" header signal. */
export function invoicePaceLabel(invoice: Invoice): string | null {
  const ref = invoice.submitted_at || invoice.created_at;
  if (invoice.status === 'VOIDED') return null;
  if (invoice.paid_at) {
    const d = differenceInDays(new Date(invoice.paid_at), new Date(ref));
    return `Paid in ${Math.max(d, 0)} ${d === 1 ? 'day' : 'days'}`;
  }
  if (invoice.status === 'SUBMITTED' || invoice.status === 'APPROVED') {
    const d = differenceInDays(new Date(), new Date(ref));
    return `Outstanding ${Math.max(d, 0)} ${d === 1 ? 'day' : 'days'}`;
  }
  return null;
}

interface InvoiceTimelineProps {
  invoice: Invoice;
  refreshKey?: number | undefined;
  /** Resolves a company id to its display name, for payment entries. */
  companyName?: ((orgId: string | null | undefined) => string | null | undefined) | undefined;
}

export function InvoiceTimeline({ invoice, refreshKey = 0, companyName }: InvoiceTimelineProps) {
  const [names, setNames] = useState<Record<string, string>>({});
  const [events, setEvents] = useState<InvoicePaymentEvent[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchPaymentEvents(invoice.id)
      .then((rows) => { if (!cancelled) setEvents(rows); })
      .catch(() => { if (!cancelled) setEvents([]); });
    return () => { cancelled = true; };
  }, [invoice.id, invoice.status, invoice.payment_sent_at, refreshKey]);

  const actorIds = [
    invoice.created_by,
    invoice.submitted_by,
    invoice.approved_by,
    invoice.rejected_by,
    invoice.paid_by,
    invoice.voided_by,
    ...events.map((e) => e.actor_user_id),
  ].filter((v): v is string => !!v);

  useEffect(() => {
    const ids = Array.from(new Set(actorIds));
    if (ids.length === 0) return;
    let cancelled = false;
    (async () => {
      // Invoice actor columns store auth user ids, which map to profiles.user_id
      const { data } = await supabase
        .from('profiles')
        .select('user_id, full_name, email')
        .in('user_id', ids);
      if (cancelled || !data) return;
      const map: Record<string, string> = {};
      for (const p of data as { user_id: string; full_name: string | null; email: string | null }[]) {
        map[p.user_id] = p.full_name || p.email || 'Unknown user';
      }
      setNames(map);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actorIds.join(',')]);

  const steps: Step[] = [
    {
      key: 'created',
      label: 'Created',
      at: invoice.created_at,
      by: invoice.created_by,
      icon: FileText,
      tone: 'text-muted-foreground',
    },
    {
      key: 'submitted',
      label: 'Submitted',
      at: invoice.submitted_at,
      by: invoice.submitted_by,
      icon: Send,
      tone: 'text-type-sov',
      pendingLabel: 'Not submitted yet',
    },
  ];

  if (invoice.status === 'REJECTED' || invoice.rejected_at) {
    steps.push({
      key: 'rejected',
      label: 'Rejected',
      at: invoice.rejected_at,
      by: invoice.rejected_by,
      icon: XCircle,
      tone: 'text-destructive',
      note: invoice.rejection_reason,
    });
  }

  steps.push({
    key: 'approved',
    label: 'Approved',
    at: invoice.approved_at,
    by: invoice.approved_by,
    icon: CheckCircle2,
    tone: 'text-state-approved',
    pendingLabel: 'Awaiting approval',
  });

  const paymentNote = [
    invoice.payment_method,
    invoice.payment_reference ? `Ref ${invoice.payment_reference}` : null,
    invoice.payment_note,
  ].filter(Boolean).join(' · ') || null;

  for (const e of events) {
    const corrected = e.event_type === 'SENT_CORRECTED' || e.event_type === 'RECEIVED_CORRECTED';
    const details = [
      e.payment_date ? `${corrected ? 'Was dated' : 'Dated'} ${format(new Date(e.payment_date), 'MMM d, yyyy')}` : null,
      e.method,
      e.reference ? `Ref ${e.reference}` : null,
      e.note,
      e.reason ? `Reason: ${e.reason}` : null,
    ].filter(Boolean).join(' · ') || null;
    steps.push({
      key: e.id,
      label: PAYMENT_EVENT_LABEL[e.event_type],
      at: e.created_at,
      by: e.actor_user_id,
      company: (() => { const n = companyName?.(e.actor_org_id); return n && n !== '—' ? n : null; })(),
      icon: corrected ? Undo2 : e.event_type === 'SENT' ? Send : DollarSign,
      tone: corrected ? 'text-destructive' : e.event_type === 'SENT' ? 'text-state-open' : 'text-state-approved-foreground',
      note: details,
    });
  }

  const receivedLogged = events.some((e) => e.event_type === 'RECEIVED');
  if (invoice.status !== 'PAID') {
    steps.push({
      key: 'paid',
      label: 'Payment received',
      at: null,
      icon: DollarSign,
      tone: 'text-state-approved-foreground',
      pendingLabel: invoice.payment_sent_at ? 'Awaiting confirmation from the issuing company' : 'Awaiting payment',
    });
  } else if (!receivedLogged) {
    // Paid before payment history existed
    steps.push({
      key: 'paid',
      label: 'Paid',
      at: invoice.paid_at,
      by: invoice.paid_by,
      icon: DollarSign,
      tone: 'text-state-approved-foreground',
      note: paymentNote,
    });
  }

  if (invoice.voided_at) {
    steps.push({
      key: 'voided',
      label: 'Voided',
      at: invoice.voided_at,
      by: invoice.voided_by,
      icon: Ban,
      tone: 'text-muted-foreground',
      note: invoice.void_reason,
    });
  }

  const completed = steps.filter((s) => s.at);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Payment Timeline
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <ol className="relative space-y-3.5">
          {steps.map((step, i) => {
            const Icon = step.at ? step.icon : Circle;
            const prev = completed[completed.indexOf(step) - 1];
            const gap =
              step.at && prev?.at
                ? differenceInDays(new Date(step.at), new Date(prev.at))
                : null;
            const isLast = i === steps.length - 1;
            return (
              <li key={step.key} className="relative flex gap-3">
                {!isLast && (
                  <span
                    className="absolute left-[11px] top-6 bottom-[-14px] w-px bg-border"
                    aria-hidden
                  />
                )}
                <span
                  className={cn(
                    'relative z-10 flex h-[23px] w-[23px] shrink-0 items-center justify-center rounded-full border bg-card',
                    step.at ? 'border-border' : 'border-dashed border-border'
                  )}
                >
                  <Icon className={cn('h-3.5 w-3.5', step.at ? step.tone : 'text-muted-foreground/50')} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className={cn('text-sm font-semibold', !step.at && 'text-muted-foreground/70')}>
                      {step.label}
                    </span>
                    {step.at ? (
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {format(new Date(step.at), 'MMM d, yyyy · h:mm a')}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground/70">
                        {step.pendingLabel || 'Pending'}
                      </span>
                    )}
                    {gap !== null && gap > 0 && (
                      <span className="font-mono text-[11px] text-muted-foreground/80">+{gap}d</span>
                    )}
                  </div>
                  {step.at && ((step.by && names[step.by]) || step.company) && (
                    <p className="text-xs text-muted-foreground break-words">
                      by {[step.by ? names[step.by] : null, step.company].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {step.at && step.note && (
                    <p className="text-xs text-muted-foreground mt-0.5 break-words">{step.note}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
