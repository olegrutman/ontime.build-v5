import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from '@/lib/router-compat';
import { format } from 'date-fns';
import { ArrowLeft, ArrowRight, CalendarDays, Camera, ClipboardList, Clock3, FileText, Loader2, Plus, Search, ShieldCheck, TriangleAlert } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { C, KpiCard } from '@/components/shared/KpiCard';
import { FieldReportPhotoGallery, type FieldReportPhoto } from './FieldReportPhotoGallery';
import { cn } from '@/lib/utils';
import { refreshFieldReportViews } from '@/lib/fieldReportRefresh';
import { loadFieldReportRegister, startFieldReportWith } from '@/lib/fieldReportsData';
import { FIELD_REPORT_FILTERS, fieldReportHours, fieldReportOpenLabel, fieldReportStatus, fieldReportTitle, fieldRegisterTiles, isFieldReportParty, isOwnFieldDraft } from '@/lib/fieldReportView';
import { DailyReportDetailPage } from './DailyReportDetailPage';
import { RequestFieldReportButton } from './RequestFieldReportButton';
import { DailySummaryPanel } from './DailySummaryPanel';
import { PeriodSummaryPanel } from './PeriodSummaryPanel';

const db = supabase as any;
export function DailyReportsPage({ projectId, projectName = 'Project', projectAddress }: { projectId: string; projectName?: string | undefined; projectAddress?: string | undefined }) {
  const { user, userOrgRoles } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<string>('All reports');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const today = format(new Date(), 'yyyy-MM-dd');
  const orgIds = userOrgRoles.map(r => r.organization_id);
  const crewIds = userOrgRoles.filter(r => ['FC', 'TC'].includes(r.organization?.type as string)).map(r => r.organization_id);
  const key = ['daily-report-register', projectId, user?.id];
  const refresh = () => refreshFieldReportViews(qc, projectId);
  const { data, isLoading, error } = useQuery({ queryKey: key, enabled: !!user, queryFn: () => loadFieldReportRegister(db, { projectId, orgIds, crewIds }) });
  const reports = data?.reports || [];
  const items = data?.items || [];
  const companyName = (r: any) => data?.companies.find((c: any) => c.id === r.crew_org_id)?.name || 'Crew';
  const reportItems = (id: string) => items.filter(i => i.report_id === id);
  const privateParty = (r: any) => isFieldReportParty(r, orgIds);
  const status = (r: any) => fieldReportStatus(r, orgIds);
  const selected = reports.find(r => r.id === params.get('report'));
  const photosFor = (id: string) => (data?.photos || []).filter(p => p.report_id === id);
  const tiles = fieldRegisterTiles(reports, items, orgIds, today);
  const pending = tiles.pending;
  const shown = reports.filter(r => (!date || r.report_date === date) && (filter === 'All reports' || status(r) === filter) && `${companyName(r)} ${r.id} ${reportItems(r.id).map(i => i.description).join(' ')}`.toLowerCase().includes(search.toLowerCase()));
  const open = (id?: string) => setParams(previous => {
    const updated = new URLSearchParams(previous);
    if (id) updated.set('report', id);
    else updated.delete('report');
    return updated;
  });
  const requestedView = params.get('view');
  const view = requestedView === 'summary' ? 'summary' : requestedView === 'period' ? 'period' : 'reports';
  const setView = (next: 'reports' | 'summary' | 'period') => setParams(previous => {
    const updated = new URLSearchParams(previous);
    updated.delete('report');
    updated.delete('from');
    updated.delete('to');
    if (next === 'reports') updated.delete('view');
    else updated.set('view', next);
    return updated;
  });
  const start = async () => {
    if (!user || !data?.pair || busy) return;
    const existing = reports.find(r => isOwnFieldDraft(r, crewIds) && r.report_date === today);
    if (existing) { open(existing.id); return; }
    setBusy(true);
    try {
      const id = await startFieldReportWith(db, { projectId, pair: data.pair, date: today, userId: user.id });
      await refresh();
      setBusy(false);
      open(id);
    } catch (createError: any) {
      setBusy(false);
      toast({ title: 'Could not start report', description: createError.message, variant: 'destructive' });
    }
  };
  const statusBadge = (r: any) => <span className={cn('self-start rounded-full px-2.5 py-1 text-[11px] font-semibold', status(r) === 'Released' || status(r) === 'Reviewed' ? 'bg-state-approved-bg text-state-approved-foreground' : status(r) === 'Draft' ? 'bg-muted text-muted-foreground' : 'bg-state-open-bg text-state-open-foreground')}>{status(r)}</span>;
  if (isLoading) return <div className="flex items-center gap-2 py-10 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Loading field reports…</div>;
  if (error) return <div className="py-6 space-y-3"><p className="text-destructive">Could not load field reports.</p><Button variant="outline" onClick={refresh}>Try again</Button></div>;
  if (params.get('report') && !selected) return <div className="space-y-3 py-6"><p className="text-muted-foreground">This report is not available.</p><Button variant="outline" onClick={() => open()}><ArrowLeft />All Field Reports</Button></div>;
  if (selected) return <DailyReportDetailPage key={selected.id} report={selected} items={reportItems(selected.id)} photos={photosFor(selected.id)} projectName={projectName} projectAddress={projectAddress} crewName={companyName(selected)} reviewerName={data?.companies.find((c: any) => c.id === selected.reviewer_org_id)?.name || 'Subcontractor'} isCrewDraft={isOwnFieldDraft(selected, crewIds)} reviewer={orgIds.includes(selected.reviewer_org_id)} privateParty={privateParty(selected)} status={status(selected)} onChange={refresh} onBack={() => open()} onDeleted={async () => { await refresh(); open(); }} />;
  return <div className="space-y-4"><header className="flex flex-wrap justify-between items-end gap-3"><div><p className="text-[11px] font-semibold uppercase text-muted-foreground">Field operations</p><h1 className="font-heading text-4xl font-semibold">Field Reports</h1><p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays size={14} />{format(new Date(), 'EEEE, MMMM d, yyyy')}</p></div><div className="flex max-w-full flex-wrap gap-2"><RequestFieldReportButton projectId={projectId} />{data?.pair && <Button disabled={busy} onClick={start} data-sasha-target="new-field-report">{busy ? <Loader2 className="animate-spin" /> : <Plus />}New Field Report</Button>}</div></header>
    <div role="tablist" aria-label="Field Reports view" className="inline-flex max-w-full flex-wrap rounded-xl border border-border bg-muted p-1">{([['reports', 'Company reports'], ['summary', 'Daily summary'], ['period', 'Summary report']] as const).map(([value, label]) => <button key={value} role="tab" aria-selected={view === value} onClick={() => setView(value)} className={cn('min-h-[40px] rounded-lg px-3 text-sm font-semibold transition-colors sm:px-4', view === value ? 'bg-command text-command-foreground' : 'text-muted-foreground hover:text-foreground')}>{label}</button>)}</div>
    <p className="text-xs text-muted-foreground">{view === 'summary' ? 'One dated overview of the reports you can see, plus site-wide notes.' : view === 'period' ? 'A printable monthly or custom-period report covering field operations, financials and order activity.' : 'Each company records its work, hours, photos and material needs once.'}</p>
    {view === 'period' ? <PeriodSummaryPanel projectId={projectId} projectName={projectName} projectAddress={projectAddress} onOpenReport={id => open(id)} /> : view === 'summary' ? <DailySummaryPanel projectId={projectId} onOpenReport={id => open(id)} /> : <>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5"><KpiCard accent={C.amber} icon={<ClipboardList size={18} />} iconBg={C.amberPale} label="Reports today" value={String(tiles.reportsToday)} sub="Reports visible to your company" /><KpiCard accent={C.blue} icon={<Clock3 size={18} />} iconBg={C.blueBg} label="Reported crew hours" value={`${tiles.hoursToday} h`} sub="Reported today · not payroll" /><KpiCard accent={C.green} icon={<ShieldCheck size={18} />} iconBg={C.greenBg} label="Released updates" value={String(tiles.releasedToday)} sub="From today’s reports" /><KpiCard accent={C.red} icon={<TriangleAlert size={18} />} iconBg={C.redBg} label="Awaiting your review" value={String(pending.length)} sub="Reports with undecided items"><div className="p-4 space-y-2">{pending.length ? pending.map(r => <Button key={r.id} variant="outline" onClick={() => open(r.id)}>{companyName(r)} · {r.report_date}<ArrowRight /></Button>) : <p className="text-sm text-muted-foreground">No reports awaiting your review.</p>}</div></KpiCard></div>
    <div className="flex flex-wrap items-center gap-2"><div className="flex flex-wrap gap-1">{FIELD_REPORT_FILTERS.map(f => <Button key={f} size="sm" variant="ghost" aria-pressed={filter === f} onClick={() => setFilter(f)} className={cn('text-xs', filter === f && 'bg-command text-command-foreground hover:bg-command hover:text-command-foreground')}>{f}</Button>)}</div><div className="relative w-full sm:ml-auto sm:w-56"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Search field reports" placeholder="Search crew or report…" className="pl-9" value={search} onChange={e => setSearch(e.target.value)} /></div><Input className="w-full sm:w-40" type="date" aria-label="Filter report date" value={date} onChange={e => setDate(e.target.value)} />{date && <Button variant="ghost" size="sm" onClick={() => setDate('')}>All dates</Button>}</div>
    <div className="space-y-3">{shown.map(r => { const entries = reportItems(r.id); const hours = fieldReportHours(entries); return <article key={r.id} className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm"><div className="flex flex-wrap justify-between gap-2 border-b border-border bg-accent px-4 py-3"><span className="flex items-center gap-2 text-xs"><FileText size={15} /><span className="font-mono font-semibold">{format(new Date(r.report_date + 'T12:00:00'), 'MMM d, yyyy')}</span></span>{statusBadge(r)}</div><div className="p-4 space-y-3"><div><p className="text-xs font-semibold text-muted-foreground">{companyName(r)}</p><h2 className="mt-1 font-heading text-2xl font-semibold break-words">{fieldReportTitle(entries)}</h2></div><div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground"><span className="flex gap-1.5 items-center"><ClipboardList size={14} />{entries.length} field updates</span><span className="flex gap-1.5 items-center"><Clock3 size={14} /><span className="font-mono">{hours} h</span></span><span className="flex gap-1.5 items-center"><Camera size={14} />{photosFor(r.id).length} photos</span></div><FieldReportPhotoGallery photos={photosFor(r.id).slice(0,3)} title="Field photos" /></div><div className="flex justify-end border-t border-border px-4 py-2"><Button variant="ghost" size="sm" onClick={() => open(r.id)}>{fieldReportOpenLabel(r, entries, orgIds, crewIds)}<ArrowRight /></Button></div></article>; })}{!shown.length && <div className="border-t border-border py-10 text-center"><ClipboardList className="mx-auto mb-3 h-8 w-8 text-muted-foreground" /><h2 className="font-heading text-2xl">{reports.length ? 'No matching reports' : 'No field reports yet'}</h2><p className="mt-1 text-sm text-muted-foreground">{reports.length ? 'Try another date or search.' : 'Released field updates will appear here.'}</p></div>}</div>
    </>}
  </div>;
}