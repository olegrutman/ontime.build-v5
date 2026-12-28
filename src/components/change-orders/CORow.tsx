import { CO_BILL_LABEL, coRowAge, coRowText } from '@/lib/coListView';
import { cn } from '@/lib/utils';
import type { ChangeOrderWithMembers } from '@/hooks/useChangeOrders';
import type { COStatus } from '@/types/changeOrder';
import { COApprovalTrail } from './COApprovalTrail';
import { isCOApprovedForViewer } from '@/lib/coApprovalDisplay';
import { EntrySourcePill } from './EntrySourcePill';
import { COCorrectionBadge } from './COCorrectionBadge';
import { COExternalApprovedBadge } from './COExternalApprovedBadge';
import { COPricingTypeBadge } from './COPricingTypeBadge';

interface CORowProps {
  co: ChangeOrderWithMembers;
  onClick: (id: string) => void;
  /** this CO is waiting on the viewer's organization */
  needsAction?: boolean | undefined;
  /** show a checkbox instead of navigating on click (proposal bundling) */
  selectable?: boolean | undefined;
  isSelected?: boolean | undefined;
  onSelect?: ((id: string, selected: boolean) => void) | undefined;
  /** already part of an active proposal */
  bundledLabel?: string | null | undefined;
}

const BILL_CLS: Record<string, string> = {
  not_billed: 'border-border bg-muted text-muted-foreground',
  draft: 'border-border bg-muted text-foreground',
  invoiced: 'border-secondary/30 bg-secondary/10 text-secondary',
  partly_paid: 'border-secondary/30 bg-secondary/10 text-secondary',
  paid: 'border-state-approved/30 bg-state-approved/10 text-state-approved',
};

const money = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function CORow({ co, onClick, needsAction = false, selectable = false, isSelected = false, onSelect, bundledLabel = null }: CORowProps) {

  const status = co.status as COStatus;
  // Viewer-scoped amount only — never fall back to the upstream submitted price.
  const amount = (co as { display_total?: number | undefined }).display_total ?? 0;
  const isApproved = isCOApprovedForViewer(status, co.crew_handoff);
  const isClosed = status === 'withdrawn' || status === 'rejected';
  const { label: ageLabel, stale } = coRowAge(co);
  const { summary: shownSummary, scopeNames: distinctScopeNames } = coRowText(co);
  const summary = shownSummary;
  const showSummary = !!shownSummary;

  return (
    <article
      onClick={() => (selectable ? onSelect?.(co.id, !isSelected) : onClick(co.id))}
      data-sasha-card="Change Order"
      data-sasha-target="change-order-row"
      className={cn(
        'group cursor-pointer rounded-2xl border border-border bg-card p-4 shadow-sm transition-shadow hover:shadow-md',
        'flex flex-col gap-3 md:grid md:grid-cols-12 md:items-center md:gap-4 md:px-6 md:py-4',
        'border-b-4',
        isApproved ? 'border-b-emerald-500' : needsAction ? 'border-b-secondary' : 'border-b-border',
        isClosed && 'opacity-60',
        selectable && isSelected && 'ring-2 ring-secondary',
      )}
    >
      {/* Description & requester */}
      <div className="min-w-0 space-y-1 md:col-span-5">
        <div className="flex flex-wrap items-center gap-2">
          {selectable && (
            <span
              className={cn(
                'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                isSelected ? 'border-secondary bg-secondary text-secondary-foreground' : 'border-border bg-background',
              )}
              aria-hidden
            >
              {isSelected && <span className="text-[9px] font-bold leading-none">✓</span>}
            </span>
          )}
          <span className="rounded bg-muted px-2 py-0.5 font-mono text-[0.65rem] font-semibold text-muted-foreground">
            {co.co_number ?? '—'}
          </span>
          {bundledLabel && (
            <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wider text-muted-foreground">
              In {bundledLabel}
            </span>
          )}
          <EntrySourcePill source={(co as { entry_source?: 'picker_v3' | 'ai_intake' | 'guided_v4' | 'field_pn' | null | undefined }).entry_source} />
          <COCorrectionBadge correction={co.correction} />
          <COExternalApprovedBadge co={co} />

          {co.pricing_type && <COPricingTypeBadge pricingType={co.pricing_type} />}
        </div>
        <h3
          className={cn(
            'text-sm font-semibold leading-snug text-foreground line-clamp-2',
            isClosed && 'line-through text-muted-foreground',
          )}
        >
          {co.title ?? co.co_number ?? 'Untitled'}
        </h3>
        {showSummary && (
          <p className="mt-0.5 text-xs leading-snug text-muted-foreground line-clamp-2">{summary}</p>
        )}
        {distinctScopeNames.length > 0 && (
          <p className="mt-0.5 text-xs leading-snug text-foreground/80 line-clamp-2">
            <span className="font-medium text-muted-foreground">Scope: </span>
            {distinctScopeNames.join(' · ')}
          </p>
        )}
      </div>

      {/* Approval trail */}
      <div className="md:col-span-3">
        <COApprovalTrail status={status} pricingReadiness={co.pricing_readiness} keptInternal={co.kept_internal}
          crewHandoff={co.crew_handoff} />
      </div>

      {/* Amount */}
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 md:col-span-2 md:block md:text-right">
        <p className="shrink-0 text-[0.6rem] font-semibold uppercase tracking-wider text-muted-foreground md:hidden">Amount</p>
        <p className="shrink-0 whitespace-nowrap font-mono tabular-nums text-base font-semibold text-foreground md:text-lg">
          {money(amount ?? 0)}
        </p>
        {typeof co.my_cost === 'number' && co.my_cost > 0 && (
          <p className="whitespace-nowrap font-mono tabular-nums text-[0.7rem] text-muted-foreground">
            Your cost {money(co.my_cost)}
          </p>
        )}
        {isApproved && co.billing_state && (
          <span className={cn('mt-1 inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wider', BILL_CLS[co.billing_state])}>
            {CO_BILL_LABEL[co.billing_state]}
            {co.billing_state === 'invoiced' || co.billing_state === 'partly_paid' ? ` · ${money(co.billed_amount ?? 0)}` : ''}
          </span>
        )}

      </div>

      {/* Age / flag */}
      <div className="flex items-center justify-between gap-2 md:col-span-2 md:flex-col md:items-end md:justify-center md:gap-1">
        <span
          className={cn(
            'font-mono tabular-nums text-xs font-semibold',
            stale ? 'text-secondary' : 'text-muted-foreground',
          )}
        >
          {ageLabel}
        </span>
        {needsAction && !isApproved && !isClosed && (
          <span className="inline-flex items-center rounded-full border border-secondary/30 bg-secondary/10 px-2 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wider text-secondary">
            Your move
          </span>
        )}
      </div>
    </article>
  );
}
