import { useMemo, type ReactNode } from 'react';
import { useNavigate } from '@/lib/router-compat';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Package } from 'lucide-react';
import { OrgInviteBanner } from '@/components/dashboard/OrgInviteBanner';
import { PendingInvitesPanel } from '@/components/dashboard/PendingInvitesPanel';
import { OnboardingChecklist } from '@/components/dashboard/OnboardingChecklist';
import { DashboardHero } from '@/components/dashboard/DashboardHero';
import { useSupplierDashboardData } from '@/hooks/useSupplierDashboardData';
import { C, fontVal, fontLabel, fmt, KpiCard, Pill, Bar, THead, TdN, TdM, TRow, ProjectCard, BAR_COLORS, type PillType } from '@/components/shared/KpiCard';
import { KpiGrid } from '@/components/shared/KpiGrid';
import { SupplierCashPipeline } from '@/components/dashboard/supplier/SupplierCashPipeline';
import { SupplierProjectSnapshot } from '@/components/dashboard/supplier/SupplierProjectSnapshot';
import { SupplierMetricStrip } from '@/components/dashboard/supplier/SupplierMetricStrip';
import { SupplierProjectHealthHub } from '@/components/dashboard/supplier/SupplierProjectHealthHub';
import { SupplierTeamPortfolioStrip, useSupplierTeam } from '@/components/dashboard/supplier/SupplierTeamPortfolioStrip';
import { useAuth } from '@/hooks/useAuth';
import { useEffect, useState } from 'react';



/* ─── Types ─── */
interface ProjectWithDetails {
  id: string; name: string; status: string; contractValue: number | null;
  pendingActions: number; build_type: string; project_type: string; updated_at: string;
}
interface AttentionItem { id: string; type: string; title: string; projectName: string; projectId: string; }
interface PendingInvite { id: string; projectId: string; projectName: string; invitedByOrgName: string; role: string; }
interface StatusCounts { setup: number; active: number; on_hold: number; completed: number; archived: number; }

export interface SupplierDashboardViewProps {
  projects: ProjectWithDetails[];
  attentionItems: AttentionItem[];
  pendingInvites: PendingInvite[];
  statusCounts: StatusCounts;
  profile: { first_name?: string | null | undefined; phone?: string | null | undefined } | null;
  organization: any;
  userSettings: any;
  updateUserSettings: (s: any) => Promise<void>;
  isOrgAdmin: boolean;
  userOrgRolesLength: number;
  orgType: string | null;
  orgId: string | undefined;
  soleMember: boolean;
  onSetSoleMember: () => void;
  onSetPartOfTeam: () => void;
  onRefresh: () => Promise<void>;
  loading: boolean;
}

// Human-readable phase/project_type labels
const PROJECT_TYPE_LABEL: Record<string, string> = {
  residential: 'Residential',
  commercial: 'Commercial',
  mixed_use: 'Mixed Use',
  apartments_mf: 'Apartments / Multi-Family',
  single_family: 'Single Family',
  multi_family: 'Multi-Family',
  industrial: 'Industrial',
  retail: 'Retail',
  office: 'Office',
  healthcare: 'Healthcare',
  education: 'Education',
  hospitality: 'Hospitality',
};
const formatPhase = (raw: string | null | undefined): string => {
  if (!raw) return '—';
  if (PROJECT_TYPE_LABEL[raw]) return PROJECT_TYPE_LABEL[raw];
  return raw.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
};

export function SupplierDashboardView({
  projects, attentionItems, pendingInvites,
  statusCounts, profile, organization, userSettings, updateUserSettings,
  isOrgAdmin, userOrgRolesLength, orgType, orgId, soleMember,
  onSetSoleMember, onSetPartOfTeam, onRefresh,
}: SupplierDashboardViewProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { members: team, loaded: teamLoaded } = useSupplierTeam(orgId);
  const [teamSel, setTeamSel] = useState<string | null>(null);
  const { projectFinancials, upcomingDeliveries: allDeliveries, acceptedProjects, loading: supplierLoading, error: supplierError, refetch: refetchSupplier } = useSupplierDashboardData();

  const showOnboarding = userSettings && !userSettings.onboarding_dismissed;
  const profileComplete = !!(profile?.first_name && profile?.phone);
  const orgComplete = !!(organization?.address?.street);
  const teamInvited = !isOrgAdmin || (userOrgRolesLength > 1) || soleMember;
  const projectCreated = projects.length > 0;
  const activeProjects = projects.filter(p => !['archived', 'completed'].includes(p.status));

  const handleRefresh = async () => { await Promise.all([onRefresh(), refetchSupplier()]); };

  // Build display rows from supplier-side financials, joining with projects table for type/status
  const dpAll = useMemo(() => projectFinancials.map(pf => {
    const proj = projects.find(p => p.id === pf.projectId);
    const phaseRaw = pf.projectType || proj?.project_type || null;

    // Project-level risk: ≤0 On Track, 0–5% over Watch, >5% over Over Budget
    const overPct = pf.estimate > 0 ? (pf.overBy / pf.estimate) * 100 : (pf.overBy > 0 ? 100 : 0);
    const projectRisk: 'On Track' | 'Watch' | 'Over Budget' =
      pf.overBy <= 0 ? 'On Track' : overPct <= 5 ? 'Watch' : 'Over Budget';

    // Pack-level risk: any pack overrun escalates risk
    const packRisk: 'On Track' | 'Watch' | 'Over Budget' =
      pf.packsOverCount === 0 ? 'On Track'
        : pf.worstPackPct <= 5 ? 'Watch'
        : 'Over Budget';

    // Combined = worse of the two
    const rank = { 'On Track': 0, 'Watch': 1, 'Over Budget': 2 } as const;
    const risk = rank[packRisk] >= rank[projectRisk] ? packRisk : projectRisk;

    // Display "over" amount: prefer pack overage when project rollup is $0 but packs are over
    const displayOverBy = Math.max(pf.overBy, pf.packOverBy);

    return {
      projectId: pf.projectId,
      name: pf.projectName,
      status: pf.status || proj?.status || 'active',
      phase: formatPhase(phaseRaw),
      estimate: pf.estimate,
      pendingEstimate: pf.pendingEstimate,
      pendingEstimateCount: pf.pendingEstimateCount,
      ordered: pf.ordered,
      billed: pf.billed,
      received: pf.received,
      overBy: pf.overBy,
      packsOverCount: pf.packsOverCount,
      packOverBy: pf.packOverBy,
      packOverDetails: pf.packOverDetails,
      displayOverBy,
      daysSinceLastPayment: pf.daysSinceLastPayment,
      risk,
    };
  }), [projectFinancials, projects]);

  // Role-aware default: people limited to assigned projects open on their own book; managers/accountants open on the whole company.
  useEffect(() => {
    if (teamSel !== null || !teamLoaded) return;
    const me = team.find(m => m.userId === user?.id);
    setTeamSel(me && me.scope === 'assigned' && !me.isAdmin && me.projectIds.size > 0 && !/account(ant|ing)/i.test(me.title) ? me.userId : 'all');
  }, [teamLoaded, team, user?.id, teamSel]);
  const sel = teamSel ?? 'all';
  const dp = useMemo(() => {
    if (sel === 'all') return dpAll;
    const assigned = new Set(team.flatMap(m => [...m.projectIds]));
    const mine = team.find(m => m.userId === sel)?.projectIds;
    return dpAll.filter(d => sel === 'unassigned' ? !assigned.has(d.projectId) : !!mine?.has(d.projectId));
  }, [dpAll, sel, team]);
  const upcomingDeliveries = useMemo(() => {
    const ids = new Set(dp.map(d => d.projectId));
    return allDeliveries.filter(d => ids.has(d.projectId));
  }, [allDeliveries, dp]);

  // Forecast table excludes archived/completed projects (consistent with other sections)
  const forecastRows = useMemo(
    () => dp.filter(p => !['archived', 'completed'].includes(p.status)),
    [dp]
  );

  const totalEstimate = dp.reduce((s, p) => s + p.estimate, 0);
  const totalOrdered = dp.reduce((s, p) => s + p.ordered, 0);
  const totalBilled = dp.reduce((s, p) => s + p.billed, 0);
  const totalReceived = dp.reduce((s, p) => s + p.received, 0);
  const totalOver = dp.reduce((s, p) => s + Math.max(p.overBy, p.packOverBy), 0);
  const totalOutstanding = totalBilled - totalReceived;
  const totalNotBilled = dp.reduce((sum, p) => sum + Math.max(0, p.ordered - p.billed), 0);
  const orderedPct = totalEstimate > 0 ? Math.round((totalOrdered / totalEstimate) * 100) : 0;
  const billedPct = totalOrdered > 0 ? Math.round((totalBilled / totalOrdered) * 100) : 0;
  const receivedPct = totalBilled > 0 ? Math.round((totalReceived / totalBilled) * 100) : 0;
  const overCount = forecastRows.filter(p => p.overBy > 0 || p.packsOverCount > 0).length;
  const onTrackCount = dp.filter(p => p.risk === 'On Track' && (p.estimate > 0 || p.ordered > 0 || p.billed > 0)).length;
  const activeProjectCount = dp.filter(p => !['archived', 'completed'].includes(p.status)).length;
  const daysVals = forecastRows.map(p => p.daysSinceLastPayment).filter((d): d is number => d !== null);
  const avgDaysSincePayment = daysVals.length > 0
    ? Math.round(daysVals.reduce((s, d) => s + d, 0) / daysVals.length)
    : null;

  // Active = any supplier activity OR not archived/completed
  const projectsWithActivity = dp.filter(p =>
    (p.estimate > 0 || p.ordered > 0 || p.billed > 0) &&
    !['archived', 'completed'].includes(p.status)
  );

  const goToProject = (pid: string) => navigate(`/project/${pid}`);

  if (supplierError) return <div role="alert" className="p-4 text-destructive">Could not load supplier totals. <Button variant="outline" onClick={refetchSupplier}>Retry</Button></div>;
  if (supplierLoading) return <div className="p-4 text-muted-foreground">Loading supplier totals…</div>;

  return (
    <div className="space-y-4">
        <DashboardHero
          firstName={profile?.first_name || null}
          orgName={organization?.name || null}
          orgTypeLabel={orgType}
          statusCounts={statusCounts}
          attentionCount={attentionItems.length + pendingInvites.length}
        />

        {showOnboarding && (
          <OnboardingChecklist profileComplete={profileComplete} orgComplete={orgComplete} teamInvited={teamInvited} projectCreated={projectCreated}
            orgType={orgType} onDismiss={async () => { await updateUserSettings({ onboarding_dismissed: true }); }}
            onMarkSoleMember={onSetSoleMember} onMarkPartOfTeam={onSetPartOfTeam} />
        )}

        {/* ─── Catalog management entry ─── */}
        <button
          onClick={() => navigate('/supplier/inventory')}
          data-sasha-target="supplier-catalog"
          className="w-full flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-left hover:border-primary transition-colors"
        >
          <span className="flex items-center gap-2.5">
            <Package className="w-4 h-4 text-primary" strokeWidth={1.8} />
            <span>
              <span className="block text-[0.85rem] font-bold text-foreground">Catalog Management</span>
              <span className="block text-[0.7rem] uppercase tracking-wider text-muted-foreground">Products, pricing, import &amp; export</span>
            </span>
          </span>
          <span className="text-[0.75rem] font-semibold text-primary">Open →</span>
        </button>

        <OrgInviteBanner />
        {pendingInvites.length > 0 && <PendingInvitesPanel invites={pendingInvites} onRefresh={handleRefresh} />}

        {/* ─── Sales team portfolio (filters the whole dashboard) ─── */}
        {team.length > 1 && (
          <SupplierTeamPortfolioStrip
            members={team}
            selected={sel}
            onSelect={setTeamSel}
            rows={dpAll.filter(d => !['archived', 'completed'].includes(d.status)).map(d => ({
              projectId: d.projectId, ordered: d.ordered, billed: d.billed, received: d.received,
              alert: d.displayOverBy > 0 || (d.billed - d.received > 0 && (d.daysSinceLastPayment ?? 0) > 30),
            }))}
          />
        )}

        {/* ─── Project health & actions hub ─── */}
        <SupplierProjectHealthHub
          rows={dp.map(d => ({ ...d, builder: acceptedProjects.find(a => a.projectId === d.projectId)?.gcName || 'Builder' }))}
          deliveries={upcomingDeliveries}
        />

        {/* ─── Cash Pipeline ─── */}
        <SupplierCashPipeline
          totalEstimate={totalEstimate}
          totalOrdered={totalOrdered}
          totalBilled={totalBilled}
          totalReceived={totalReceived}
          totalOutstanding={totalOutstanding}
          totalOver={totalOver}
          orderedPct={orderedPct}
          billedPct={billedPct}
          receivedPct={receivedPct}
          activeProjects={activeProjectCount}
        />

        {/* ─── Project snapshot funnel ─── */}
        <SupplierProjectSnapshot rows={dp} deliveries={upcomingDeliveries} />

        {/* ─── Secondary metric strip ─── */}
        <SupplierMetricStrip
          activeProjects={activeProjectCount}
          overBudgetCount={overCount}
          upcomingDeliveries={upcomingDeliveries.length}
          avgDaysSincePayment={avgDaysSincePayment}
        />



        {/* ─── Scheduled Deliveries ─── */}
        <div style={{ background: C.surface, borderRadius: 14, border: `1px solid ${C.border}`, overflow: 'hidden', ...fontLabel }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', borderBottom: `1px solid ${C.border}` }}>
            <span style={{ fontWeight: 700, fontSize: '0.88rem', color: C.ink }}>🚚 Scheduled Deliveries</span>
            <span style={{ fontSize: '0.68rem', fontWeight: 600, color: C.amber }}>{upcomingDeliveries.length} upcoming</span>
          </div>
          {upcomingDeliveries.length === 0 ? (
            <div style={{ padding: '24px 16px', textAlign: 'center' }}>
              <span style={{ fontSize: '0.78rem', color: C.muted }}>No scheduled deliveries</span>
            </div>
          ) : (
            <>
            <div className="sm:hidden">
              {upcomingDeliveries.map((d, i) => (
                <button key={i} type="button" onClick={() => goToProject(d.projectId)}
                  className="flex w-full min-w-0 items-start justify-between gap-3 border-b border-border px-4 py-3 text-left last:border-b-0">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-foreground">{d.poNumber}</span>
                    <span className="block break-words text-xs text-muted-foreground">{d.projectName} · {format(new Date(d.deliveryDate), 'MMM d, yyyy')}</span>
                    <span className="mt-1 inline-block"><Pill type="pa">{d.status}</Pill></span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap font-mono text-sm tabular-nums text-foreground">{d.total !== null ? fmt(d.total) : '—'}</span>
                </button>
              ))}
            </div>
            <div className="hidden sm:block" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 600 }}>
                <THead cols={['PO #', 'Project', 'Delivery Date', 'Status', 'Total']} />
                <tbody>
                  {upcomingDeliveries.map((d, i) => (
                    <TRow key={i} onClick={() => goToProject(d.projectId)} cells={[
                      <TdN>{d.poNumber}</TdN>,
                      <span>{d.projectName}</span>,
                      <span style={{ fontSize: '0.74rem' }}>{format(new Date(d.deliveryDate), 'MMM d, yyyy')}</span>,
                      <Pill type="pa">{d.status}</Pill>,
                      <TdM>{d.total !== null ? fmt(d.total) : '—'}</TdM>,
                    ]} />
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>

        {/* ─── Project Budget Forecast ─── */}
        <div style={{ background: C.surface, borderRadius: 14, border: `1px solid ${C.border}`, overflow: 'hidden', ...fontLabel }}>
          <div style={{ padding: '14px 16px', borderBottom: `1px solid ${C.border}` }}>
            <span style={{ fontWeight: 700, fontSize: '0.88rem', color: C.ink }}>⚠️ Project Budget Forecast</span>
          </div>
          {forecastRows.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: C.muted, fontSize: '0.78rem' }}>
              No active projects with supplier activity yet
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 700 }}>
                <THead cols={['Project', 'Estimate', 'Total Ordered', 'Extra / Over', 'Billed', 'Received', 'AR Outstanding', 'Risk']} />
                <tbody>
                  {(() => {
                    let fEst = 0, fOrd = 0, fBilled = 0, fRec = 0, fOver = 0, fOut = 0;
                    const rows = forecastRows.map((p, i) => {
                      const bPct = p.ordered > 0 ? Math.round((p.billed / p.ordered) * 100) : 0;
                      const rPct = p.billed > 0 ? Math.round((p.received / p.billed) * 100) : 0;
                      const outBal = Math.max(0, p.billed - p.received);
                      const overAmt = Math.max(p.overBy, p.packOverBy);
                      fEst += p.estimate; fOrd += p.ordered; fBilled += p.billed;
                      fRec += p.received; fOver += overAmt; fOut += outBal;
                      const riskPill: PillType =
                        p.risk === 'Over Budget' ? 'pr' : p.risk === 'Watch' ? 'pa' : 'pg';
                      const tip = p.packOverDetails.length > 0
                        ? `Packs over budget: ${p.packOverDetails.slice(0, 4).map(d => `${d.packName} +${Math.round(d.overPct)}%`).join(', ')}`
                        : '';
                      return (
                        <TRow key={i} onClick={() => goToProject(p.projectId)} cells={[
                          <TdN>{p.name}</TdN>,
                          <TdM>{p.estimate > 0 ? fmt(p.estimate) : '—'}</TdM>,
                          <TdM>{p.ordered > 0 ? fmt(p.ordered) : '—'}</TdM>,
                          overAmt > 0
                            ? <span style={{ color: C.red, fontWeight: 700 }} title={tip}>
                                +{fmt(overAmt)}{p.packsOverCount > 0 ? ` (${p.packsOverCount} pack${p.packsOverCount > 1 ? 's' : ''})` : ''}
                              </span>
                            : <span>—</span>,
                          p.billed > 0 ? <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Bar pct={bPct} color={C.blue} /><TdM>{fmt(p.billed)}</TdM></div> : <span>—</span>,
                          p.received > 0 ? <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Bar pct={rPct} color={C.green} /><TdM>{fmt(p.received)}</TdM></div> : <span>—</span>,
                          <TdM>{outBal > 0 ? fmt(outBal) : '—'}</TdM>,
                          <span title={tip}><Pill type={riskPill}>{p.risk}</Pill></span>,
                        ]} />
                      );
                    });
                    rows.push(
                      <TRow key="total" isTotal cells={[
                        '—',
                        <TdM>{fmt(fEst)}</TdM>,
                        <TdM>{fmt(fOrd)}</TdM>,
                        fOver > 0 ? <span style={{ color: C.red, fontWeight: 700 }}>+{fmt(fOver)}</span> : <span>—</span>,
                        <TdM>{fmt(fBilled)}</TdM>,
                        <TdM>{fmt(fRec)}</TdM>,
                        <TdM>{fmt(fOut)}</TdM>,
                        '—',
                      ]} />
                    );
                    return rows;
                  })()}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {/* ─── Drill into each stage ─── */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, paddingTop: 4 }}>
          <span style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: C.muted, ...fontLabel }}>
            Drill into each stage
          </span>
          <span style={{ fontSize: '0.7rem', color: C.faint, ...fontLabel }}>
            Click any card to expand the full breakdown
          </span>
        </div>

        {/* ─── 6 KPI Cards: 3-col grid × 2 rows ─── */}
        <KpiGrid>


          {/* Card 1 — Total Estimate Value */}
          <KpiCard
            accent={C.navy} icon="📐" iconBg={C.surface2} label="TOTAL ESTIMATE VALUE" value={fmt(totalEstimate)}
            sub={`Across ${dp.filter(p => p.estimate > 0).length} projects · approved estimates`}
            pills={[{ type: 'pm', text: 'Estimates' }]}
            idx={0}
            headerAction={dp.length > 0 ? (
              <button
                onClick={(e) => { e.stopPropagation(); navigate(`/project/${dp[0]!.projectId}`); }}
                style={{
                  fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px',
                  color: C.amber, background: 'none', border: 'none', cursor: 'pointer', padding: 0, whiteSpace: 'nowrap',
                }}
              >
                {dp.some(p => p.estimate > 0) ? 'Edit estimate →' : 'Add estimate →'}
              </button>
            ) : undefined}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <THead cols={['Project', 'Estimate', 'Action']} />
              <tbody>
                {dp.map((p, i) => (
                  <TRow key={i} onClick={() => goToProject(p.projectId)} cells={[
                    <TdN>{p.name}</TdN>,
                    <TdM>{p.estimate > 0 ? fmt(p.estimate) : '—'}</TdM>,
                    <button
                      onClick={(e) => { e.stopPropagation(); navigate(`/project/${p.projectId}`); }}
                      style={{
                        fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px',
                        color: C.amber, background: 'none', border: 'none', cursor: 'pointer', padding: 0, whiteSpace: 'nowrap',
                      }}
                    >
                      {p.estimate > 0 ? 'Edit →' : 'Add →'}
                    </button>,
                  ]} />
                ))}
                <TRow isTotal cells={['—', <TdM>{fmt(totalEstimate)}</TdM>, '—']} />
              </tbody>
            </table>
          </KpiCard>

          {/* Card 2 — Total Ordered */}
          <KpiCard accent={C.amber} icon="📦" iconBg={C.amberPale} label="TOTAL ORDERED" value={fmt(totalOrdered)} sub={`${orderedPct}% of total estimate value`}
            pills={[{ type: 'pa', text: `${orderedPct}% of est` }]} idx={1}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <THead cols={['Project', 'Estimate', 'Ordered', 'Δ Variance', 'Usage %']} />
              <tbody>
                {dp.map((p, i) => {
                  const variance = p.ordered - p.estimate;
                  const usage = p.estimate > 0 ? Math.round((p.ordered / p.estimate) * 100) : 0;
                  const vColor = variance > 0 ? C.yellow : C.green;
                  const barCol = variance > 0 ? C.yellow : C.green;
                  return (
                    <TRow key={i} onClick={() => goToProject(p.projectId)} cells={[
                      <TdN>{p.name}</TdN>,
                      <TdM>{p.estimate > 0 ? fmt(p.estimate) : '—'}</TdM>,
                      <TdM>{p.ordered > 0 ? fmt(p.ordered) : '—'}</TdM>,
                      p.estimate > 0 ? <span style={{ color: vColor, fontWeight: 600, fontSize: '0.74rem' }}>{variance >= 0 ? `+${fmt(variance)}` : `-${fmt(Math.abs(variance))}`}</span> : <span>—</span>,
                      p.estimate > 0 ? <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Bar pct={usage} color={barCol} /><span style={{ fontSize: '0.68rem', fontWeight: 600 }}>{usage}%</span></div> : <span>—</span>,
                    ]} />
                  );
                })}
                <TRow isTotal cells={['—', <TdM>{fmt(totalEstimate)}</TdM>, <TdM>{fmt(totalOrdered)}</TdM>, <span style={{ color: totalOrdered - totalEstimate >= 0 ? C.yellow : C.green, fontWeight: 600 }}>{totalOrdered - totalEstimate >= 0 ? `+${fmt(totalOrdered - totalEstimate)}` : `-${fmt(Math.abs(totalOrdered - totalEstimate))}`}</span>, `${orderedPct}%`]} />
              </tbody>
            </table>
          </KpiCard>

          {/* Card 3 — Extra / Over-Ordered */}
          <KpiCard accent={C.red} icon="⚠️" iconBg={C.redBg} label="EXTRA / OVER-ORDERED" value={totalOver > 0 ? `+${fmt(totalOver)}` : '$0'} sub={overCount > 0 ? `${overCount} project${overCount > 1 ? 's' : ''} over estimate` : 'All projects on track'}
            pills={[
              ...(overCount > 0 ? [{ type: 'pr' as PillType, text: `${overCount} project over` }] : []),
              { type: 'pg' as PillType, text: `${onTrackCount} on track` },
            ]} idx={2}>
            <div style={{ padding: '12px' }}>
              {overCount > 0 ? (
                <>
                  <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.7px', color: C.faint, fontWeight: 600, padding: '4px 0 8px', ...fontLabel }}>Projects With Variance</div>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <THead cols={['Project', 'Estimated', 'Ordered', 'Over By', 'Risk']} />
                    <tbody>
                      {dp.filter(p => p.overBy > 0 || p.packsOverCount > 0).map((p, i) => {
                        const overAmt = Math.max(p.overBy, p.packOverBy);
                        const tip = p.packOverDetails.length > 0
                          ? p.packOverDetails.slice(0, 4).map(d => `${d.packName} +${Math.round(d.overPct)}%`).join(', ')
                          : '';
                        return (
                          <TRow key={i} onClick={() => goToProject(p.projectId)} cells={[
                            <TdN>{p.name}</TdN>,
                            <TdM>{fmt(p.estimate)}</TdM>,
                            <TdM>{fmt(p.ordered)}</TdM>,
                            <span style={{ color: C.red, fontWeight: 700 }} title={tip}>
                              +{fmt(overAmt)}{p.packsOverCount > 0 ? ` (${p.packsOverCount} pack${p.packsOverCount > 1 ? 's' : ''})` : ''}
                            </span>,
                            <span title={tip}><Pill type="pr">{p.risk}</Pill></span>,
                          ]} />
                        );
                      })}
                    </tbody>
                  </table>
                </>
              ) : (
                <div style={{ textAlign: 'center', padding: 20, color: C.muted, fontSize: '0.78rem' }}>
                  ✅ No projects over budget
                </div>
              )}
            </div>
          </KpiCard>

          {/* Card 4 — Total Billed */}
          <KpiCard accent={C.blue} icon="🧾" iconBg={C.blueBg} label="TOTAL BILLED" value={fmt(totalBilled)} sub={`${billedPct}% of ordered value invoiced`}
            pills={[{ type: 'pb', text: `${billedPct}% billed` }]} idx={3}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <THead cols={['Project', 'Ordered', 'Billed', '% Billed', 'Outstanding to Bill']} />
              <tbody>
                {dp.map((p, i) => {
                  const pctBilled = p.ordered > 0 ? Math.round((p.billed / p.ordered) * 100) : 0;
                  const outToBill = Math.max(0, p.ordered - p.billed);
                  const barCol = pctBilled >= 100 ? C.green : C.blue;
                  return (
                    <TRow key={i} onClick={() => goToProject(p.projectId)} cells={[
                      <TdN>{p.name}</TdN>,
                      <TdM>{p.ordered > 0 ? fmt(p.ordered) : '—'}</TdM>,
                      <TdM>{p.billed > 0 ? fmt(p.billed) : '—'}</TdM>,
                      p.ordered > 0 ? <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Bar pct={pctBilled} color={barCol} /><span style={{ fontSize: '0.68rem', fontWeight: 600 }}>{pctBilled}%</span></div> : <span>—</span>,
                      <TdM>{outToBill > 0 ? fmt(outToBill) : '—'}</TdM>,
                    ]} />
                  );
                })}
                <TRow isTotal cells={['—', <TdM>{fmt(totalOrdered)}</TdM>, <TdM>{fmt(totalBilled)}</TdM>, `${billedPct}%`, <TdM>{fmt(totalNotBilled)}</TdM>]} />
              </tbody>
            </table>
          </KpiCard>

          {/* Card 5 — Total Received */}
          <KpiCard accent={C.green} icon="✅" iconBg={C.greenBg} label="TOTAL RECEIVED" value={fmt(totalReceived)} sub={`${receivedPct}% of billed amount collected`}
            pills={[{ type: 'pg', text: `${receivedPct}% received` }]} idx={4}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <THead cols={['Project', 'Billed', 'Received', '% Collected', 'Outstanding Balance']} />
              <tbody>
                {dp.map((p, i) => {
                  const pctCollected = p.billed > 0 ? Math.round((p.received / p.billed) * 100) : 0;
                  const outBal = Math.max(0, p.billed - p.received);
                  const barCol = pctCollected >= 90 ? C.green : C.amber;
                  return (
                    <TRow key={i} onClick={() => goToProject(p.projectId)} cells={[
                      <TdN>{p.name}</TdN>,
                      <TdM>{p.billed > 0 ? fmt(p.billed) : '—'}</TdM>,
                      <TdM>{p.received > 0 ? fmt(p.received) : '—'}</TdM>,
                      p.billed > 0 ? <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Bar pct={pctCollected} color={barCol} /><span style={{ fontSize: '0.68rem', fontWeight: 600 }}>{pctCollected}%</span></div> : <span>—</span>,
                      <TdM>{outBal > 0 ? fmt(outBal) : '—'}</TdM>,
                    ]} />
                  );
                })}
                <TRow isTotal cells={['—', <TdM>{fmt(totalBilled)}</TdM>, <TdM>{fmt(totalReceived)}</TdM>, `${receivedPct}%`, <TdM>{fmt(totalOutstanding)}</TdM>]} />
              </tbody>
            </table>
          </KpiCard>

          {/* Card 6 — Outstanding Balance */}
          <KpiCard accent={C.yellow} icon="💵" iconBg={C.yellowBg} label="OUTSTANDING BALANCE" value={fmt(totalOutstanding)} sub={`${fmt(totalNotBilled)} not yet invoiced (future billings)`}
            pills={[{ type: 'pw', text: 'Receivable' }]} idx={5}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <THead cols={['Project', 'Billed', 'Received', 'Outstanding', 'Days Since Last Pmt']} />
              <tbody>
                {dp.filter(p => p.billed - p.received > 0).map((p, i) => {
                  const outBal = p.billed - p.received;
                  const daysVal = p.daysSinceLastPayment;
                  const daysColor = daysVal === null ? C.muted : daysVal > 30 ? C.red : daysVal > 14 ? C.yellow : C.muted;
                  return (
                    <TRow key={i} onClick={() => goToProject(p.projectId)} cells={[
                      <TdN>{p.name}</TdN>,
                      <TdM>{fmt(p.billed)}</TdM>,
                      <TdM>{fmt(p.received)}</TdM>,
                      <TdM>{fmt(outBal)}</TdM>,
                      <span style={{ color: daysColor, fontWeight: daysVal !== null && daysVal > 14 ? 600 : 400, fontSize: '0.74rem' }}>{daysVal === null ? 'No payments yet' : `${daysVal}d`}</span>,
                    ]} />
                  );
                })}
                <TRow isTotal cells={['—', '—', '—', <TdM>{fmt(totalOutstanding)}</TdM>, '—']} />
              </tbody>
            </table>
          </KpiCard>
        </KpiGrid>




        <div style={{ height: 24 }} />
    </div>
  );
}
