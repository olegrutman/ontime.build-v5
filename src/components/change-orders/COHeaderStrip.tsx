import { cn } from '@/lib/utils';
import { CO_STATUS_LABELS } from '@/types/changeOrder';
import type { ChangeOrder, COStatus, COCreatedByRole } from '@/types/changeOrder';
import { ArrowRight, Clock3, Gauge, LockKeyhole, Pencil } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { cleanTitle } from '@/lib/coTitle';
import { CODescriptionEditor } from './CODescriptionEditor';
import { COPricingTypeChange } from './COPricingTypeChange';
import { coPricingStatusLabel, type COPricingReadiness } from '@/lib/coPricingReadiness';
import { CO_PRICING_PRESENTATION } from '@/lib/coPricingPresentation';

interface COHeaderStripProps {
  /** Crew view: its own pricing agreement replaces the upstream order status. */
  crewHandoff?: 'not_sent' | 'sent' | 'accepted' | undefined;
  co: ChangeOrder;
  role: COCreatedByRole;
  myOrgName: string;
  pricingReadiness?: COPricingReadiness | undefined;
  myOrgId?: string | undefined;
  fromLabel: string;
  toLabel: string;
  documentActions?: ReactNode | undefined;
  /** Running-order workspace header: project eyebrow, title first, work and pricing status side by side. */
  workspace?: { projectName: string; workLabel: string } | undefined;
}

export function COHeaderStrip({
  co,
  role,
  myOrgName,
  pricingReadiness,
  crewHandoff,
  myOrgId,
  fromLabel,
  toLabel,
  documentActions,
  workspace,
}: COHeaderStripProps) {
  const status = co.status as COStatus;
  const isWithdrawn = status === 'withdrawn';
  const userName = co.title && co.title !== co.co_number ? co.title : null;
  const isCreator = !!myOrgId && co.org_id === myOrgId && !isWithdrawn;
  const summary = (co as { problem_summary?: string | null | undefined }).problem_summary ?? '';
  const canRename = !isCreator && !['approved', 'contracted', 'withdrawn'].includes(status);
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(co.title ?? '');
  const [saving, setSaving] = useState(false);
  const documentLabel = co.document_type === 'WO' ? 'Work order workspace' : 'Change order workspace';
  const crewLabel = crewHandoff === 'accepted' ? 'Your pricing accepted' : crewHandoff === 'sent' ? 'Pricing sent · in review' : crewHandoff === 'not_sent' ? 'Your pricing · not sent' : null;
  const statusLabel = crewLabel ?? coPricingStatusLabel(status, pricingReadiness, co.kept_internal) ?? CO_STATUS_LABELS[status];
  const pricingPresentation = CO_PRICING_PRESENTATION[co.pricing_type];
  const PricingIcon = co.pricing_type === 'fixed' ? LockKeyhole : co.pricing_type === 'tm' ? Clock3 : Gauge;

  const saveTitle = async () => {
    const next = cleanTitle(draft);
    if (!next || next === co.title) { setEditing(false); return; }
    setSaving(true);
    const { data, error } = await supabase.from('change_orders').update({ title: next }).eq('id', co.id).select('id');
    setSaving(false);
    if (error || !data?.length) {
      toast({ title: 'Could not rename', description: error?.message ?? 'You do not have permission to rename this order.', variant: 'destructive' });
      return;
    }
    setEditing(false);
    qc.invalidateQueries({ queryKey: ['co-detail', co.id] });
    qc.invalidateQueries({ queryKey: ['change-orders', co.project_id] });
  };

  const titleControls = (
    <>
          {editing ? (
            <input
              autoFocus
              aria-label="Order title"
              value={draft}
              maxLength={100}
              disabled={saving}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={saveTitle}
              onKeyDown={(event) => {
                if (event.key === 'Enter') saveTitle();
                if (event.key === 'Escape') { setDraft(co.title ?? ''); setEditing(false); }
              }}
              className="mt-2 w-full rounded-md border border-white/20 bg-white/10 px-2 py-1 text-sm text-white outline-hidden placeholder:text-white/40"
            />
          ) : canRename ? (
            <button
              type="button"
              onClick={() => { setDraft(co.title ?? ''); setEditing(true); }}
              className="group mt-2 flex max-w-full items-start gap-1.5 text-left text-sm text-white/70 hover:text-white"
              aria-label="Rename order"
            >
              <span className="break-words">{workspace ? (userName ? 'Rename' : 'Add a title') : userName ?? 'Add a title'}</span>
              <Pencil className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
            </button>
          ) : isCreator ? (
            <CODescriptionEditor
              coId={co.id}
              status={status}
              title={co.title ?? ''}
              description={summary}
              label="Edit title & description"
              triggerClassName="group mt-2 -mx-1.5 block max-w-full rounded-md px-1.5 py-1 text-left hover:bg-white/10 transition-colors"
            >
              <span className="flex items-start gap-1.5 text-sm text-white/80 group-hover:text-white">
                <span className="break-words">{workspace ? 'Edit title & description' : userName ?? 'Add a title'}</span>
                <Pencil className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
              </span>
              <span className="mt-1 block whitespace-pre-line break-words text-xs text-white/60">{summary || 'Add a description'}</span>
            </CODescriptionEditor>
          ) : userName && !workspace ? (
            <p className="mt-2 break-words text-sm text-white/70">{userName}</p>
          ) : null}
          {!(isCreator && !canRename && !editing) && summary && <p className="mt-1 whitespace-pre-line break-words text-xs text-white/60">{summary}</p>}
    </>
  );

  if (workspace) {
    const pricingStatus = <>Work: {workspace.workLabel} <span aria-hidden className="px-1.5">·</span> Pricing: {statusLabel}</>;
    return (
      <header className={cn('rounded-2xl bg-command px-4 py-5 text-command-foreground shadow-sm sm:px-6', isWithdrawn && 'opacity-60')}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 flex-1">
            <p className="break-words text-[11px] uppercase text-command-muted">
              {workspace.projectName} · {co.document_type === 'WO' ? 'Work order' : 'Change order'} {co.co_number ?? ''}
            </p>
            <h1 className={cn('mt-2 break-words font-heading text-3xl font-bold normal-case leading-tight [overflow-wrap:anywhere] sm:text-[34px]', isWithdrawn && 'line-through')}>
              {userName ?? co.co_number ?? (co.document_type === 'WO' ? 'Work Order' : 'Change Order')}
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-command-muted">
              <span className="min-w-0 break-words">{fromLabel || myOrgName}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 break-words">{toLabel}</span>
            </p>
            {titleControls}
          </div>
          <div className="flex min-w-0 flex-col gap-3 lg:items-end lg:pt-1.5 lg:text-right">
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-command sm:text-[11px]">
                <PricingIcon className="h-3.5 w-3.5 shrink-0" />{pricingPresentation.label}
              </span>
              {!isWithdrawn && <COPricingTypeChange co={co} myOrgId={myOrgId} part="button" isSubcontractor={role === 'TC'} />}
            </div>
            <p className="text-xs text-command-muted">{pricingStatus}</p>
            {co.pricing_type === 'nte' && (
              <p className="font-mono text-xs text-command-muted">
                Authorized ceiling: {co.nte_cap != null ? `$${Number(co.nte_cap).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Not set'}
              </p>
            )}
          </div>
        </div>
        {!isWithdrawn && <COPricingTypeChange co={co} myOrgId={myOrgId} part="pending" />}
        {documentActions}
      </header>
    );
  }

  return (
    <header className={cn('rounded-2xl bg-[hsl(var(--foreground))] px-4 py-4 text-white shadow-sm sm:px-5', isWithdrawn && 'opacity-60')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[0.62rem] uppercase tracking-[0.25em] text-white/60">{documentLabel}</p>
        <div className="flex max-w-full flex-wrap items-center justify-end gap-2">
          <span className={cn(
            'inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-wider',
            co.pricing_type === 'fixed' && 'border-state-approved/40 bg-state-approved/15 text-state-approved',
            co.pricing_type === 'tm' && 'border-type-project/40 bg-type-project/15 text-type-project',
            co.pricing_type === 'nte' && 'border-state-open/40 bg-state-open/15 text-state-open',
          )}>
            <PricingIcon className="h-3.5 w-3.5 shrink-0" />{pricingPresentation.label}
          </span>
          {!isWithdrawn && <COPricingTypeChange co={co} myOrgId={myOrgId} part="button" isSubcontractor={role === 'TC'} />}
          <span className={cn(
            'inline-flex max-w-full items-center rounded-md border px-2.5 py-1 text-center text-[0.68rem] font-bold uppercase tracking-wider',
            crewHandoff ? (crewHandoff === 'accepted' ? 'border-state-approved/30 bg-state-approved/15 text-state-approved' : 'border-white/15 bg-white/10 text-white/80')
            : status === 'approved' || status === 'contracted'
              ? 'border-state-approved/30 bg-state-approved/15 text-state-approved'
              : status === 'submitted'
                ? 'border-type-sov/30 bg-type-sov/15 text-type-sov'
                : status === 'rejected' || status === 'withdrawn'
                  ? 'border-destructive/30 bg-destructive/15 text-destructive'
                  : 'border-white/15 bg-white/10 text-white/80',
          )}>
            {statusLabel}
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className={cn('break-words font-heading text-[1.75rem] font-bold uppercase leading-none tracking-normal [overflow-wrap:anywhere] sm:text-4xl', isWithdrawn && 'line-through')}>
            {co.co_number ?? (co.document_type === 'WO' ? 'Work Order' : 'Change Order')}
          </h1>
          {titleControls}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs sm:max-w-[46%]">
          <span className="min-w-0 break-words font-semibold text-white">{fromLabel || myOrgName}</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-white/40" />
          <span className="min-w-0 break-words font-semibold text-white">{toLabel}</span>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
        <PricingIcon className="mt-0.5 h-4 w-4 shrink-0 text-white/70" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white/90">What to expect</p>
          <p className="mt-0.5 text-xs leading-relaxed text-white/65">{pricingPresentation.expectation}</p>
          {co.pricing_type === 'nte' && (
            <p className="mt-1.5 font-mono text-xs font-semibold text-white/85">
              Authorized ceiling: {co.nte_cap != null ? `$${Number(co.nte_cap).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Not set'}
            </p>
          )}
        </div>
      </div>

      {!isWithdrawn && <COPricingTypeChange co={co} myOrgId={myOrgId} part="pending" />}

      {documentActions}
    </header>
  );
}
