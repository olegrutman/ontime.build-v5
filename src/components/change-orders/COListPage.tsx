import { useMemo, useState } from 'react';
import { useNavigate } from '@/lib/router-compat';
import { CheckSquare, FileText, Loader2, Plus, X } from 'lucide-react';
import { useChangeOrders } from '@/hooks/useChangeOrders';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { coLabel, coAbbrev, docTypeFromMode } from '@/lib/coLabel';

import { COMoneyBar } from './COMoneyBar';
import { CORow } from './CORow';
import { COProposalsCard } from './COProposalsCard';


import { useCORoleContext } from '@/hooks/useCORoleContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePermission } from '@/components/auth/RequirePermission';
import { useCOsInProposals } from '@/hooks/useCOProposals';
import { useCOCorrections } from '@/hooks/useCOCorrections';
import { correctionLabel, correctionNeedsAction, primaryCorrection } from '@/lib/coCorrection';
import { isCOApprovedForViewer } from '@/lib/coApprovalDisplay';





interface COListPageProps {
  projectId: string;
  isTM?: boolean | undefined;
}

type FilterKey = 'all' | 'my_action' | 'in_progress' | 'approved_filter' | 'withdrawn_filter' | 'crew_approved' | 'corrections';

export function COListPage({ projectId, isTM = false }: COListPageProps) {
  const dt = docTypeFromMode(isTM);
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { userOrgRoles } = useAuth();
  const orgId = userOrgRoles?.[0]?.organization_id ?? null;
  const { changeOrders: orders, isLoading } = useChangeOrders(projectId);
  const { data: corrections = [] } = useCOCorrections(projectId);
  const orgType = String(userOrgRoles?.[0]?.organization?.type ?? '').toUpperCase();
  // A submitted order waits on its reviewer, never on the company that sent it.
  const isSubmittedReviewer = (co: { org_id: string; assigned_to_org_id: string | null; created_by_role?: string | null | undefined; crew_approved_at?: string | null | undefined }) =>
    orgType === 'GC'
      ? co.org_id === orgId || co.assigned_to_org_id === orgId
      : orgType === 'TC' && co.created_by_role === 'FC' && co.assigned_to_org_id === orgId && !co.crew_approved_at;
  const awaitsMyAction = (co: any) =>
    correctionNeedsAction(co.correction, orgId) ||
    (co.status === 'submitted' && isSubmittedReviewer(co)) ||
    (co.status === 'closed_for_pricing' && (co.org_id === orgId || co.assigned_to_org_id === orgId)) ||
    (co.status === 'work_in_progress' && co.assigned_to_org_id === orgId);
  const changeOrders = useMemo(() => orders.map(co => ({ ...co, correction: primaryCorrection(corrections.filter(c => c.co_id === co.id), orgId) })), [orders, corrections, orgId]);


  const canCreateCO = usePermission('canCreateChangeOrders');
  // Navigate to the new Picker v3 full-page wizard
  const openNewPicker = () => navigate(`/project/${projectId}/change-orders/start`);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const bundledMap = useCOsInProposals(projectId);

  function handleCardClick(id: string) {
    navigate(`/project/${projectId}/change-orders/${id}`);
  }

  function toggleSelect(id: string, selected: boolean) {
    setSelectedIds(prev => (selected ? [...prev, id] : prev.filter(x => x !== id)));
  }

  function exitSelection() {
    setSelectionMode(false);
    setSelectedIds([]);
  }

  const total = changeOrders.length;


  // Stats — preserves BUG 2, 3 fixes
  const stats = useMemo(() => {
    let totalValue = 0;
    let pendingApproval = 0;
    let awaitingPricing = 0;
    let approvedBillableValue = 0;
    let approvedCount = 0;
    let myActionCount = 0;
    let inProgressCount = 0;
    let withdrawnCount = 0;

    // Always use the viewer-scoped amount: a crew must only ever total up its own
    // billable rows, never the subcontractor's upstream price.
    const amountOf = (co: typeof changeOrders[number]) =>
      (co as { display_total?: number | undefined }).display_total ?? 0;

    for (const co of changeOrders) {
      if (co.status !== 'draft' && co.status !== 'withdrawn') totalValue += amountOf(co);
      if (co.status === 'submitted' && isSubmittedReviewer(co)) pendingApproval++;
      if (co.status === 'closed_for_pricing') awaitingPricing++;
      if (isCOApprovedForViewer(co.status, co.crew_handoff)) {
        approvedBillableValue += amountOf(co);
        approvedCount++;
      }
      if (!isCOApprovedForViewer(co.status, co.crew_handoff) && ['draft', 'shared', 'work_in_progress', 'closed_for_pricing', 'submitted'].includes(co.status)) {
        inProgressCount++;
      }
      if (co.status === 'withdrawn') withdrawnCount++;
      if (
        awaitsMyAction(co)
      ) myActionCount++;
    }

    return { totalValue, pendingApproval, awaitingPricing, approvedBillableValue, approvedCount, myActionCount, inProgressCount, withdrawnCount };
  }, [changeOrders, orgId]);

  // Crew work the subcontractor approved but hasn't sent upstream yet.
  const isCrewApproved = (co: any) =>
    co.status === 'submitted' && co.created_by_role === 'FC' && !!co.crew_approved_at && co.assigned_to_org_id === orgId;
  const crewApprovedCount = changeOrders.filter(isCrewApproved).length;

  // Filter
  const filteredCOs = useMemo(() => {
    if (filter === 'all') return changeOrders;
    if (filter === 'corrections') return changeOrders.filter(co => correctionLabel(co.correction));
    if (filter === 'my_action') return changeOrders.filter(co =>
      awaitsMyAction(co)
    );
    if (filter === 'in_progress') return changeOrders.filter(co =>
      !isCOApprovedForViewer(co.status, co.crew_handoff) && ['draft', 'shared', 'work_in_progress', 'closed_for_pricing', 'submitted'].includes(co.status)
    );
    if (filter === 'approved_filter') return changeOrders.filter(co =>
      isCOApprovedForViewer(co.status, co.crew_handoff)
    );
    if (filter === 'crew_approved') return changeOrders.filter(isCrewApproved);
    if (filter === 'withdrawn_filter') return changeOrders.filter(co => co.status === 'withdrawn');
    return changeOrders;
  }, [changeOrders, filter, orgId]);

  // Float COs needing this org's action to the top
  const sortedCOs = useMemo(() => {
    const isAction = (co: typeof filteredCOs[number]) =>
      awaitsMyAction(co);
    return [...filteredCOs].sort((a, b) => Number(isAction(b)) - Number(isAction(a)));
  }, [filteredCOs, orgId]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const needsAction = (co: typeof changeOrders[number]) =>
    awaitsMyAction(co);

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      {/* Page Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">{coLabel(dt, true)}</h2>
          <p className="mt-0.5 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {total === 0 ? `No ${coLabel(dt, true).toLowerCase()} yet` : `${total} total records`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isTM && total > 0 && (
            selectionMode ? (
              <Button variant="outline" onClick={exitSelection} className="gap-1.5 shrink-0">
                <X className="h-4 w-4" />
                Cancel
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setSelectionMode(true)} className="gap-1.5 shrink-0">
                <CheckSquare className="h-4 w-4" />
                Select for proposal
              </Button>
            )
          )}

          {canCreateCO && (
            <Button
              onClick={openNewPicker}
              className="gap-1.5 shrink-0"
              aria-label={`New ${coLabel(dt, false)}`}
              data-sasha-target="create-change-order"
            >
              <Plus className="h-4 w-4" />
              New {coAbbrev(dt)}
            </Button>
          )}
        </div>
      </div>

      {/* Money hero + metric tiles */}
      {total > 0 && <COMoneyBar changeOrders={changeOrders} abbrev={coAbbrev(dt)} />}

      {/* Saved proposals */}
      {isTM && <COProposalsCard projectId={projectId} />}


      {/* Filter pills */}
      <div className="pill-row pb-1">
        {([
          { key: 'all', label: 'All', count: total },
          { key: 'my_action', label: 'Action', count: stats.myActionCount },
          { key: 'corrections', label: 'Corrections', count: changeOrders.filter(co => correctionLabel(co.correction)).length },
          { key: 'in_progress', label: 'Active', count: stats.inProgressCount },
          { key: 'approved_filter', label: 'Approved', count: stats.approvedCount },
          ...(crewApprovedCount > 0 ? [{ key: 'crew_approved' as FilterKey, label: 'Crew approved · not forwarded', count: crewApprovedCount }] : []),
          ...(stats.withdrawnCount > 0 ? [{ key: 'withdrawn_filter' as FilterKey, label: 'Withdrawn', count: stats.withdrawnCount }] : []),
        ] as { key: FilterKey; label: string; count: number }[]).map(f => (
          <Button variant="outline"
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-medium transition-colors border whitespace-nowrap',
              filter === f.key
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card text-muted-foreground border-border hover:bg-accent',
            )}
          >
            {f.label}
            <span className="text-[11px] sm:text-xs tabular-nums opacity-70 ml-0.5">
              {f.count}
            </span>
          </Button>
        ))}
      </div>

      {/* Ledger */}
      {total === 0 ? (
        <div className="co-light-shell flex flex-col items-center justify-center py-16 text-center gap-3 px-4">
          <p className="text-lg font-medium text-foreground">No {coLabel(dt, true).toLowerCase()} yet</p>
          <p className="text-sm text-muted-foreground max-w-sm">Create a {coLabel(dt).toLowerCase()} to track scope changes on this project.</p>
          {canCreateCO && (
            <Button onClick={openNewPicker} data-sasha-target="create-change-order" className="gap-1.5 mt-2">
              <Plus className="h-4 w-4" />
              New {coLabel(dt)}
            </Button>
          )}
        </div>
      ) : sortedCOs.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-border py-14 text-center">
          <p className="text-sm font-semibold text-foreground">Nothing in this view</p>
          <p className="mt-1 text-sm text-muted-foreground">Try a different filter above.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Column headers — desktop only */}
          <div className="hidden md:grid md:grid-cols-12 md:gap-4 px-6 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <div className="col-span-5">Description &amp; reference</div>
            <div className="col-span-3">Approval trail</div>
            <div className="col-span-2 text-right">Amount</div>
            <div className="col-span-2 text-right">Age</div>
          </div>

          {sortedCOs.map(co => (
            <CORow
              key={co.id}
              co={co}
              onClick={handleCardClick}
              needsAction={needsAction(co)}
              selectable={selectionMode}
              isSelected={selectedIds.includes(co.id)}
              onSelect={toggleSelect}
              bundledLabel={bundledMap.get(co.id)?.proposal_number ?? null}
            />
          ))}
        </div>
      )}

      {/* Proposal selection bar */}
      {selectionMode && (
        <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-card/95 px-4 py-3 backdrop-blur md:bottom-0">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <p className="text-sm font-medium text-foreground">
              {selectedIds.length} selected
              <span className="ml-2 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                for one proposal
              </span>
            </p>
            <Button
              disabled={selectedIds.length === 0}
              onClick={() => navigate(`/project/${projectId}/proposals/new?ids=${selectedIds.join(',')}`)}
              className="gap-1.5"
            >
              <FileText className="h-4 w-4" />
              Create proposal
            </Button>
          </div>
        </div>
      )}
    </div>

  );
}
