import { useEffect, useState } from 'react';
import { HardHat, Package, Wrench, ClipboardList, Pencil, Plus, ShieldCheck, Wallet, TrendingUp, PiggyBank, Trash2, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CREW_BUDGET_GROUPS, crewBudgetComparison, crewLaborBreakdown, crewPay, type CrewBudget } from '@/lib/crewTracker';
import type { useCrewTracker } from '@/hooks/useCrewTracker';
import { HiredCrewTaskForm } from '@/components/project/HiredCrewTaskDialog';
import { formatCurrency, cn } from '@/lib/utils';
import { useCardCollapse } from '@/hooks/useCardCollapse';

const ICONS = { labor: HardHat, materials: Package, tools_equipment: Wrench, other: ClipboardList } as const;
const SEGMENT = { labor: 'bg-primary', materials: 'bg-accent-foreground', tools_equipment: 'bg-budget-tight', other: 'bg-muted-foreground' } as const;

type Health = 'none' | 'healthy' | 'tight' | 'over';
function health(budget: number, spent: number): Health {
  if (budget <= 0) return spent > 0 ? 'over' : 'none';
  if (spent > budget) return 'over';
  return (budget - spent) / budget < 0.15 ? 'tight' : 'healthy';
}
const HEALTH_TEXT: Record<Health, string> = { none: 'No budget', healthy: 'On track', tight: 'Tight', over: 'Over' };
const HEALTH_PILL: Record<Health, string> = {
  none: 'bg-muted text-muted-foreground',
  healthy: 'bg-budget-healthy/15 text-budget-healthy',
  tight: 'bg-budget-tight/15 text-budget-tight',
  over: 'bg-destructive/15 text-destructive',
};
const HEALTH_BAR: Record<Health, string> = { none: 'bg-muted-foreground', healthy: 'bg-budget-healthy', tight: 'bg-budget-tight', over: 'bg-destructive' };

export function CrewBudgetOverview({ tracker, onNavigate }: { tracker: ReturnType<typeof useCrewTracker>; onNavigate: (tab: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [newCrew, setNewCrew] = useState('');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [hiredTouched, setHiredTouched] = useState(false);
  const { collapsed, toggle } = useCardCollapse(`crew-budget-${tracker.projectId ?? tracker.orgId ?? 'shared'}`);
  const comparison = crewBudgetComparison(tracker.entries, tracker.budget);
  const labor = crewLaborBreakdown(tracker.entries);
  const workerBudget = 'worker_labor' in tracker.budget ? Number(tracker.budget.worker_labor ?? tracker.budget.labor) : tracker.budget.labor;
  const hiredBudget = 'hired_labor' in tracker.budget ? Number(tracker.budget.hired_labor ?? 0) : 0;
  const taskSum = tracker.tasks.reduce((s, t) => s + crewPay(Number(t.rate), Number(t.quantity)), 0);
  const editGroups = [{key:'worker_labor',label:'Worker payroll (hourly / daily)'},{key:'hired_labor',label:'Hired crews (piece-rate / task)'},...CREW_BUDGET_GROUPS.filter(g=>g.key!=='labor')];
  // While the budget modal is open, keep the hired-crew budget in step with the
  // assigned task totals — unless the user typed their own number (a buffer).
  useEffect(() => {
    if (editing && !hiredTouched) setDraft(v => ({ ...v, hired_labor: taskSum ? String(taskSum) : '' }));
  }, [editing, hiredTouched, taskSum]);
  if (tracker.loading) return <div role="status" className="h-48 animate-pulse rounded-2xl border bg-muted/40" aria-label="Loading spending and budget" />;
  if (tracker.error) return <p role="alert" className="rounded-2xl border border-destructive/30 p-4 text-destructive">Could not load spending and budget: {tracker.error.message}</p>;
  if (!tracker.orgId) return null;

  const startEditing = () => {
    setDraft(Object.fromEntries(CREW_BUDGET_GROUPS.map(g => [g.key, tracker.budget[g.key] ? String(tracker.budget[g.key]) : ''])));
    setDraft(v => ({ ...v, worker_labor: String(workerBudget), hired_labor: String(hiredBudget > 0 ? hiredBudget : taskSum || '') }));
    setHiredTouched(hiredBudget > 0 && hiredBudget !== taskSum);
    setAssigning(false);
    setEditing(true);
  };
  const draftTotal = editGroups.reduce((s, g) => s + (Number(draft[g.key]) || 0), 0);
  const total = health(comparison.totalBudget, comparison.totalActual);
  const burn = comparison.totalBudget > 0 ? Math.round((comparison.totalActual / comparison.totalBudget) * 100) : null;
  const scale = Math.max(comparison.totalBudget, comparison.totalActual, 1);

  return <section aria-label="Crew budget and spending" className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm">
    <header className="border-b bg-muted/30 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-heading text-2xl font-semibold leading-tight">Your budget & spending</h2>
          <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-budget-healthy/10 px-2.5 py-1 text-xs font-medium text-budget-healthy">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />Private to your crew · never shared
          </p>
        </div>
        <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={collapsed ? 'Expand budget and spending details' : 'Collapse budget and spending details'} aria-expanded={!collapsed} aria-controls={collapsed ? undefined : 'crew-budget-body'} onClick={toggle}>
          <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', collapsed && 'rotate-180')} />
        </Button>
      </div>
      <div className="mt-3 flex w-full flex-wrap gap-2 sm:mt-4 sm:w-auto">
        <Button variant="outline" className="min-h-11 flex-1 sm:flex-none" onClick={startEditing}><Pencil className="h-4 w-4 shrink-0" />{tracker.hasBudget ? 'Edit budget' : 'Set budget'}</Button>
        <Button className="min-h-11 flex-1 sm:flex-none" onClick={() => onNavigate('crew-tracker')}><Plus className="h-4 w-4 shrink-0" />Log spending</Button>
      </div>
    </header>

    {collapsed ? <button type="button" onClick={toggle} className="w-full px-4 py-3 text-left sm:px-5" aria-label="Expand budget and spending details">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-sm">
        <span className="font-semibold">{formatCurrency(comparison.totalActual)}</span>
        <span className="text-muted-foreground">spent of {tracker.hasBudget ? formatCurrency(comparison.totalBudget) : 'no budget'}</span>
        {burn !== null && <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', HEALTH_PILL[total])}>{burn}% used</span>}
        {tracker.hasBudget && <span className={cn('text-xs font-semibold', comparison.remaining < 0 ? 'text-destructive' : 'text-budget-healthy')}>{comparison.remaining < 0 ? `${formatCurrency(Math.abs(comparison.remaining))} over` : `${formatCurrency(comparison.remaining)} left`}</span>}
      </span>
    </button> : <div id="crew-budget-body" className="space-y-5 p-4 sm:p-5">
      {!tracker.hasBudget && <button type="button" onClick={startEditing} className="w-full rounded-xl border border-dashed p-4 text-left transition-colors hover:bg-muted/40">
        <p className="font-medium">Set a budget to see if you're on track</p>
        <p className="text-sm text-muted-foreground">Enter what you plan to spend on labor, materials, tools and other costs. Takes 30 seconds.</p>
      </button>}

      <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <Stat icon={Wallet} label="Total budget" value={tracker.hasBudget ? formatCurrency(comparison.totalBudget) : 'Not set'} />
        <Stat icon={TrendingUp} label="Spent to date" value={formatCurrency(comparison.totalActual)}
          pill={burn !== null ? <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', HEALTH_PILL[total])}>{burn}% used</span> : undefined} />
        <Stat icon={PiggyBank} label={tracker.hasBudget && comparison.remaining < 0 ? 'Over budget by' : 'Remaining'}
          value={tracker.hasBudget ? formatCurrency(Math.abs(comparison.remaining)) : 'Not set'}
          tone={tracker.hasBudget ? total : 'none'} />
      </dl>

      {(tracker.hasBudget || comparison.totalActual > 0) && <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted-foreground">
          <span className="font-medium uppercase tracking-wide">Where the money went</span>
          {tracker.hasBudget && <span className="font-mono">{formatCurrency(comparison.totalActual)} of {formatCurrency(comparison.totalBudget)}</span>}
        </div>
        <div className="relative flex h-3 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label="Spending by category">
          {CREW_BUDGET_GROUPS.map(g => comparison.actual[g.key] > 0 && <div key={g.key} className={SEGMENT[g.key]} style={{ width: `${(comparison.actual[g.key] / scale) * 100}%` }} />)}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {CREW_BUDGET_GROUPS.map(g => <li key={g.key} className="flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', SEGMENT[g.key])} />{g.label}</li>)}
        </ul>
      </div>}

      <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {CREW_BUDGET_GROUPS.map(g => {
          const Icon = ICONS[g.key];
          const b = tracker.budget[g.key], s = comparison.actual[g.key];
          const h = health(b, s);
          const pct = b > 0 ? Math.min(100, (s / b) * 100) : s > 0 ? 100 : 0;
          return <li key={g.key} className="min-w-0 rounded-xl border p-3.5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted"><Icon className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="break-words font-medium">{g.label}</h3>
                  <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold', HEALTH_PILL[h])}>{HEALTH_TEXT[h]}</span>
                </div>
                <p className="mt-0.5 break-words font-mono text-sm">
                  {formatCurrency(s)}<span className="text-muted-foreground"> / {b > 0 ? formatCurrency(b) : 'no budget'}</span>
                </p>
              </div>
              <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" aria-label={`Log ${g.label} spending`} onClick={() => onNavigate('crew-tracker')}><Plus className="h-4 w-4" /></Button>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className={cn('h-full rounded-full transition-all', HEALTH_BAR[h])} style={{ width: `${pct}%` }} /></div>
            {b > 0 && <p className={cn('mt-1.5 text-xs', s > b ? 'text-destructive' : 'text-muted-foreground')}>
              {s > b ? `${formatCurrency(s - b)} over` : `${formatCurrency(b - s)} left`}
            </p>}
          </li>;
        })}
      </ul>
      <div className="border-t pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-lg font-semibold">Labor breakdown</h3>
          <Button variant="outline" size="sm" className="min-h-11" onClick={startEditing}><Plus className="h-4 w-4 shrink-0" />Assign crew task</Button>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">{([['Worker payroll',labor.workers,workerBudget],['Hired crew payments',labor.hired,hiredBudget]] as const).map(([label,spent,budget])=><div key={label} className="min-w-0"><dt className="text-xs uppercase text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-mono text-sm">{formatCurrency(spent)} spent / {formatCurrency(budget)} budget</dd></div>)}</dl>
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Assigned hired-crew tasks</h4>
            <span className="font-mono text-xs text-muted-foreground">{formatCurrency(taskSum)} total</span>
          </div>
          {!tracker.tasks.length && <button type="button" onClick={startEditing} className="w-full rounded-xl border border-dashed p-4 text-left transition-colors hover:bg-muted/40">
            <p className="font-medium">No hired crew tasks yet</p>
            <p className="text-sm text-muted-foreground">Assign piece-rate work like wall framing or roof trusses — pick a task from your project setup. It will show up in the Crew Tracker job roll-call for progress payments.</p>
          </button>}
          <ul className="space-y-2">
            {tracker.tasks.map(t => {
              const taskTotal = crewPay(Number(t.rate), Number(t.quantity));
              const taskPaid = tracker.entries.filter(e => e.tracker_job_task_id === t.id).reduce((s,e) => s + Number(e.total_amount), 0);
              return <li key={t.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{t.crew_name}</p>
                  <p className="break-words text-xs text-muted-foreground">{t.task_name} · {Number(t.completed_percent)}% complete</p>
                </div>
                <p className="shrink-0 font-mono text-sm"><span className="font-semibold">{formatCurrency(taskTotal)}</span><span className="text-muted-foreground"> · {formatCurrency(taskPaid)} paid</span></p>
              </li>;
            })}
          </ul>
        </div>
      </div>
    </div>}

    <Dialog open={editing} onOpenChange={setEditing}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tracker.hasBudget ? 'Edit budget' : 'Set your budget'}</DialogTitle>
          <DialogDescription>Start with the work: assign hired-crew tasks, then fill in payroll and job expenses. Only your crew can see this.</DialogDescription>
        </DialogHeader>
        <form id="crew-budget-form" className="space-y-4" onSubmit={async e => {
          e.preventDefault();
          const values = Object.fromEntries(CREW_BUDGET_GROUPS.map(g => [g.key, Number(draft[g.key] || 0)])) as CrewBudget;
          const worker_labor=Number(draft["worker_labor"]||0), hired_labor=Number(draft["hired_labor"]||0);
          try { await tracker.saveBudget.mutateAsync({...values,labor:worker_labor+hired_labor,worker_labor,hired_labor}); setEditing(false); } catch { /* keep edits */ }
        }}>
          <fieldset className="space-y-3 rounded-xl border p-3">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">1 · Hired crew tasks</legend>
            <div className="space-y-2 rounded-lg bg-muted/40 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your hired crews</p>
              <div className="flex flex-wrap gap-1.5">
                {tracker.crews.map(c => <span key={c.id} className="inline-flex max-w-full items-center gap-1 rounded-full border bg-card py-1 pl-3 pr-1 text-sm"><span className="min-w-0 break-words">{c.name}</span><button type="button" aria-label={`Remove ${c.name} from list`} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-muted" onClick={() => tracker.archiveCrew.mutate(c.id)}><Trash2 className="h-3 w-3" /></button></span>)}
                {!tracker.crews.length && <p className="text-xs text-muted-foreground">Add the crews you hire once — then just pick them when assigning tasks.</p>}
              </div>
              <div className="flex gap-2">
                <Input aria-label="New hired crew name" placeholder="Crew or company name" maxLength={100} value={newCrew} onChange={e => setNewCrew(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (newCrew.trim()) tracker.saveCrew.mutate({ name: newCrew }, { onSuccess: () => setNewCrew('') }); } }} className="h-11 min-w-0" />
                <Button type="button" variant="outline" className="h-11 shrink-0" disabled={!newCrew.trim() || tracker.saveCrew.isPending} onClick={() => tracker.saveCrew.mutate({ name: newCrew }, { onSuccess: () => setNewCrew('') })}><Plus className="h-4 w-4" />Add</Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Assign the piece-rate work first — the task totals build your hired-crew budget for you.</p>
            <ul className="space-y-2">
              {tracker.tasks.map(t => {
                const taskTotal = crewPay(Number(t.rate), Number(t.quantity));
                return <li key={t.id} className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{t.crew_name}</p>
                    <p className="break-words text-xs text-muted-foreground">{t.task_name}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="font-mono text-sm font-semibold">{formatCurrency(taskTotal)}</span>
                    <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Remove task ${t.task_name}`} onClick={() => tracker.deleteTask.mutate(t.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </li>;
              })}
            </ul>
            {assigning
              ? <div className="rounded-lg border p-3">
                  <HiredCrewTaskForm tracker={tracker} projectId={tracker.projectId} open={assigning} onOpenChange={setAssigning} inline />
                </div>
              : <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => setAssigning(true)}><Plus className="h-4 w-4 shrink-0" />Assign crew task</Button>}
            <div className="space-y-1">
              <Label htmlFor="crew-budget-hired_labor" className="flex items-center gap-2"><HardHat className="h-4 w-4 shrink-0" />Hired crews (piece-rate / task)</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                <Input id="crew-budget-hired_labor" className="h-11 pl-7 font-mono" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0"
                  value={draft["hired_labor"] ?? ''} onChange={e => { setHiredTouched(true); setDraft({ ...draft, hired_labor: e.target.value }); }} />
              </div>
              {taskSum > 0 && <p className="text-xs text-muted-foreground">Tasks add up to <span className="font-mono font-medium">{formatCurrency(taskSum)}</span>{Number(draft["hired_labor"]) > taskSum ? ` — includes ${formatCurrency(Number(draft["hired_labor"]) - taskSum)} buffer` : ''}.</p>}
              {taskSum > Number(draft["hired_labor"] || 0) && <p role="alert" className="text-xs font-medium text-destructive">Assigned tasks exceed this budget by {formatCurrency(taskSum - Number(draft["hired_labor"] || 0))}.</p>}
            </div>
          </fieldset>

          <fieldset className="space-y-3 rounded-xl border p-3">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">2 · Your workers & job expenses</legend>
            {editGroups.filter(g => g.key !== 'hired_labor').map(g => {
              const Icon = ICONS[g.key as keyof typeof ICONS] ?? HardHat;
              return <div key={g.key} className="space-y-1">
                <Label htmlFor={`crew-budget-${g.key}`} className="flex items-center gap-2"><Icon className="h-4 w-4 shrink-0" />{g.label}</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                  <Input id={`crew-budget-${g.key}`} className="h-11 pl-7 font-mono" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0"
                    value={draft[g.key] ?? ''} onChange={e => setDraft({ ...draft, [g.key]: e.target.value })} />
                </div>
              </div>;
            })}
          </fieldset>
          <div className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2.5">
            <span className="text-sm font-medium">Total budget</span>
            <span className="font-mono font-semibold">{formatCurrency(draftTotal)}</span>
          </div>
        </form>
        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => setEditing(false)}>Cancel</Button>
          <Button type="submit" form="crew-budget-form" className="min-h-11" disabled={tracker.saveBudget.isPending}>{tracker.saveBudget.isPending ? 'Saving…' : 'Save budget'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}

function Stat({ icon: Icon, label, value, pill, tone = 'none' }: { icon: typeof Wallet; label: string; value: string; pill?: React.ReactNode | undefined; tone?: Health | undefined }) {
  return <div className={cn('min-w-0 rounded-xl border p-3.5', tone === 'over' && 'border-destructive/40 bg-destructive/5', tone === 'tight' && 'border-budget-tight/40 bg-budget-tight/5', tone === 'healthy' && 'border-budget-healthy/30 bg-budget-healthy/5')}>
    <dt className="flex flex-wrap items-center justify-between gap-2 text-[0.7rem] font-medium uppercase tracking-wide text-muted-foreground">
      <span className="flex items-center gap-1.5"><Icon className="h-3.5 w-3.5 shrink-0" />{label}</span>{pill}
    </dt>
    <dd className={cn('mt-1 break-words font-mono text-2xl font-semibold', tone === 'over' && 'text-destructive', tone === 'tight' && 'text-budget-tight', tone === 'healthy' && 'text-budget-healthy')}>{value}</dd>
  </div>;
}
