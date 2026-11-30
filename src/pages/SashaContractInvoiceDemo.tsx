import { useEffect, useRef, useState } from 'react';
import { Building2, CalendarDays, Check, CheckCircle2, Clock3, FileText, LockKeyhole, Plus, Send, ShieldCheck, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { OntimeLogo } from '@/components/ui/OntimeLogo';
import { useDemo } from '@/contexts/DemoContext';
import { getDemoProjectById } from '@/data/demoData';
import { useSashaGuide } from '@/hooks/useSashaGuide';
import { emitSashaGuideAction } from '@/lib/sashaGuideActions';
import { sashaDemoStepDuration } from '@/lib/sashaDemoPlayback';
import type { SashaGuideAction } from '@/types/sashaGuide';

const CONTRACT_VALUE = 120000;
const RETAINAGE_PERCENT = 10;
const INVOICE_NUMBER = 'INV-DEMO-002';
const SOV_LINES = [
  { name: 'Mobilization', percent: 10, progress: 100 },
  { name: 'Floor framing', percent: 25, progress: 60 },
  { name: 'Wall framing', percent: 40, progress: 0 },
  { name: 'Roof framing', percent: 25, progress: 0 },
];

type Stage = 'contract' | 'invoice';
type Status = 'draft' | 'submitted' | 'approved' | 'paid';

function money(value: number): string {
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

/** Billed this period, retainage held and amount due for given per-line progress (0–100). */
export function contractInvoiceTotals(progress: number[]) {
  const billed = SOV_LINES.reduce((sum, line, i) => {
    const p = Math.min(Math.max(progress[i] || 0, 0), 100);
    return sum + Math.round(CONTRACT_VALUE * line.percent * p) / 10000;
  }, 0);
  const retainage = Math.round(billed * RETAINAGE_PERCENT) / 100;
  return { billed, retainage, due: billed - retainage };
}

export default function SashaContractInvoiceDemo() {
  const { demoRole, switchRole } = useDemo();
  const { activeGuide, currentStep, mode, isPlaying, demoRunId, demoSpeed } = useSashaGuide();
  const [stage, setStage] = useState<Stage>('contract');
  const [lineCount, setLineCount] = useState(0);
  const [sovChecked, setSovChecked] = useState(false);
  const [sovLocked, setSovLocked] = useState(false);
  const [period, setPeriod] = useState({ start: '', end: '' });
  const [progress, setProgress] = useState<string[]>(['', '', '', '']);
  const [showTotals, setShowTotals] = useState(false);
  const [created, setCreated] = useState(false);
  const [status, setStatus] = useState<Status>('draft');
  const [activity, setActivity] = useState<string[]>([]);
  const project = getDemoProjectById('demo-proj-1');
  const totals = contractInvoiceTotals(progress.map(Number));
  const speedRef = useRef(demoSpeed);
  speedRef.current = demoSpeed;
  const sovTotal = SOV_LINES.slice(0, lineCount).reduce((s, l) => s + l.percent, 0);

  useEffect(() => {
    setStage('contract'); setLineCount(0); setSovChecked(false); setSovLocked(false);
    setPeriod({ start: '', end: '' }); setProgress(['', '', '', '']); setShowTotals(false);
    setCreated(false); setStatus('draft'); setActivity([]);
  }, [demoRunId]);

  useEffect(() => {
    if (activeGuide?.id !== 'complete-contract-invoice-test-drive' || mode !== 'demo' || !isPlaying || !currentStep?.demoAction || !currentStep.action) return;
    let cancelled = false;
    const timers = new Set<number>();
    const action: SashaGuideAction = currentStep.demoAction;
    const wait = (ms: number) => new Promise<void>((resolve) => {
      const t = window.setTimeout(() => { timers.delete(t); resolve(); }, ms / Math.max(0.5, speedRef.current));
      timers.add(t);
    });
    const log = (entry: string) => setActivity((prev) => (prev.includes(entry) ? prev : [...prev, entry]));

    const run = async () => {
      // Give the viewer time to read Sasha's explanation before anything changes.
      await wait(sashaDemoStepDuration(currentStep, 1) * 1.1);
      if (cancelled) return;
      switch (action) {
        case 'demo-contract-opened': break;
        case 'demo-contract-reviewed': await wait(1500); break;
        case 'demo-contract-sov-built':
          for (let i = 1; i <= SOV_LINES.length; i += 1) { if (cancelled) return; setLineCount(i); await wait(1100); }
          break;
        case 'demo-contract-sov-checked': setSovChecked(true); await wait(1200); break;
        case 'demo-contract-sov-locked': setSovLocked(true); log('Schedule of values locked'); await wait(1000); break;
        case 'demo-contract-invoice-started': setStage('invoice'); break;
        case 'demo-contract-period-set':
          setPeriod((p) => ({ ...p, start: '2026-11-01' })); await wait(900);
          setPeriod((p) => ({ ...p, end: '2026-11-30' })); await wait(800); break;
        case 'demo-contract-progress-set':
          for (let i = 0; i < SOV_LINES.length; i += 1) {
            if (cancelled) return;
            const value = String(SOV_LINES[i].progress);
            setProgress((p) => p.map((v, j) => (j === i ? value : v)));
            await wait(1100);
          }
          break;
        case 'demo-contract-retainage-shown': setShowTotals(true); await wait(2000); break;
        case 'demo-contract-created': setCreated(true); log('Draft created by the Subcontractor'); await wait(800); break;
        case 'demo-contract-submitted': setStatus('submitted'); log('Submitted to the General Contractor'); switchRole('GC'); await wait(1000); break;
        case 'demo-contract-approved': setStatus('approved'); log('Approved by the General Contractor'); await wait(1000); break;
        case 'demo-contract-paid': setStatus('paid'); log('Payment recorded · retainage still held'); await wait(1000); break;
        default: return;
      }
      if (!cancelled) emitSashaGuideAction(currentStep.action!);
    };
    void run().catch((error: unknown) => {
      console.error('Sasha contract invoice test drive action failed', error);
      if (!cancelled) toast.error('Sasha could not complete this sample step. Replay the test drive to try again.');
    });
    return () => { cancelled = true; timers.forEach((t) => window.clearTimeout(t)); timers.clear(); };
  }, [activeGuide?.id, currentStep, demoRunId, isPlaying, mode, switchRole]);

  const roleLabel = demoRole === 'GC' ? 'General Contractor' : 'Subcontractor';
  const statusLabel = { draft: 'Draft', submitted: 'Awaiting approval', approved: 'Approved', paid: 'Paid' }[status];

  return (
    <div className="min-h-screen bg-background pb-40 text-foreground lg:pb-12">
      <header className="sticky top-7 z-30 border-b border-border bg-card/95 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-3 sm:px-6">
          <OntimeLogo className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <p className="truncate font-heading text-lg font-semibold leading-tight">{project?.name ?? 'Test project'}</p>
            <p className="truncate text-[11px] text-muted-foreground">Sasha test workspace · {roleLabel}</p>
          </div>
          <Badge variant="outline" className="ml-auto shrink-0 text-[10px] sm:text-xs">Sample data</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
        <div className="flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-3 sm:items-center">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary sm:mt-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">A complete sample, safely separated</p>
            <p className="text-xs leading-relaxed text-muted-foreground">Sasha sets up and bills only a sample contract. No live contract, invoice or payment is changed.</p>
          </div>
        </div>

        {stage === 'contract' && (
          <section className="space-y-4">
            <div data-sasha-target="demo-contract-open">
              <h1 className="font-heading text-3xl font-semibold">Contract</h1>
              <p className="text-sm text-muted-foreground">Blue Sky Framers → Summit Builders · Framing package</p>
            </div>
            <Card data-sasha-target="demo-contract-terms">
              <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
                <div><p className="text-xs text-muted-foreground">Contract value</p><p className="font-mono text-xl font-semibold">{money(CONTRACT_VALUE)}</p></div>
                <div><p className="text-xs text-muted-foreground">Retainage held</p><p className="font-mono text-xl font-semibold">{RETAINAGE_PERCENT}%</p></div>
                <div className="min-w-0"><p className="text-xs text-muted-foreground">You bill</p><p className="truncate text-sm font-semibold">Summit Builders · General Contractor</p></div>
              </CardContent>
            </Card>
            <Card data-sasha-target="demo-contract-sov">
              <CardHeader><CardTitle className="flex items-center gap-2 text-base"><FileText className="h-4 w-4 text-primary" /> Schedule of values</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {lineCount === 0 && <p className="text-sm text-muted-foreground">No lines yet. Add the phases you will bill.</p>}
                {SOV_LINES.slice(0, lineCount).map((line) => (
                  <div key={line.name} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
                    <span className="min-w-0 truncate font-medium">{line.name}</span>
                    <span className="flex shrink-0 gap-4 font-mono"><span>{line.percent}%</span><span className="w-24 text-right">{money(CONTRACT_VALUE * line.percent / 100)}</span></span>
                  </div>
                ))}
                <div data-sasha-target="demo-contract-sov-total" className={`flex items-center justify-between gap-3 rounded-xl p-3 text-sm font-semibold ${sovChecked ? 'bg-state-approved-bg text-state-approved' : 'bg-muted/60'}`}>
                  <span className="flex items-center gap-2">{sovChecked && <CheckCircle2 className="h-4 w-4" />} Total</span>
                  <span className="flex shrink-0 gap-4 font-mono"><span>{sovTotal.toFixed(2)}%</span><span className="w-24 text-right">{money(CONTRACT_VALUE * sovTotal / 100)}</span></span>
                </div>
                <Button data-sasha-target="demo-contract-sov-lock" variant={sovLocked ? 'outline' : 'default'} className="w-full gap-2 sm:w-auto" disabled={sovTotal !== 100}>
                  <LockKeyhole className="h-4 w-4" /> {sovLocked ? 'Schedule locked' : 'Lock schedule of values'}
                </Button>
              </CardContent>
            </Card>
            <Button data-sasha-target="demo-contract-new-invoice" className="gap-2" disabled={!sovLocked} onClick={() => setStage('invoice')}>
              <Plus className="h-4 w-4" /> New Invoice
            </Button>
          </section>
        )}

        {stage === 'invoice' && (
          <section className="space-y-4">
            <div className="overflow-hidden rounded-2xl bg-primary p-4 text-primary-foreground sm:p-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap gap-2">
                    <Badge className="bg-white/15 text-white hover:bg-white/15">{created ? INVOICE_NUMBER : 'New invoice'}</Badge>
                    {created && <Badge className="bg-white/15 text-white hover:bg-white/15">{statusLabel}</Badge>}
                  </div>
                  <h1 className="mt-3 font-heading text-2xl font-semibold sm:text-3xl">Contract invoice to Summit Builders</h1>
                </div>
                <div className="shrink-0 lg:text-right">
                  <p className="text-xs uppercase tracking-wider text-white/70">Amount due</p>
                  <p className="font-mono text-3xl font-semibold">{money(showTotals ? totals.due : 0)}</p>
                </div>
              </div>
            </div>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-4">
                <Card>
                  <CardHeader><CardTitle className="flex items-center gap-2 text-base"><CalendarDays className="h-4 w-4 text-primary" /> Billing period</CardTitle></CardHeader>
                  <CardContent data-sasha-target="demo-contract-period" className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2"><label htmlFor="cd-start" className="text-sm font-medium">From</label><Input id="cd-start" type="date" readOnly={created} value={period.start} onChange={(e) => setPeriod((p) => ({ ...p, start: e.target.value }))} /></div>
                    <div className="space-y-2"><label htmlFor="cd-end" className="text-sm font-medium">To</label><Input id="cd-end" type="date" readOnly={created} value={period.end} onChange={(e) => setPeriod((p) => ({ ...p, end: e.target.value }))} /></div>
                  </CardContent>
                </Card>
                <Card data-sasha-target="demo-contract-progress">
                  <CardHeader><CardTitle className="text-base">Percent complete per line</CardTitle></CardHeader>
                  <CardContent className="space-y-2">
                    {SOV_LINES.map((line, i) => {
                      const p = Math.min(Math.max(Number(progress[i]) || 0, 0), 100);
                      return (
                        <div key={line.name} className="grid grid-cols-[minmax(0,1fr)_80px] items-center gap-3 rounded-xl border border-border p-3 sm:grid-cols-[minmax(0,1fr)_90px_110px]">
                          <div className="min-w-0"><p className="truncate text-sm font-medium">{line.name}</p><p className="text-xs text-muted-foreground">{money(CONTRACT_VALUE * line.percent / 100)} · billed before $0.00</p></div>
                          <div className="relative"><Input aria-label={`${line.name} percent complete`} inputMode="decimal" readOnly={created} className="pr-6 font-mono" placeholder="0" value={progress[i]} onChange={(e) => setProgress((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))} /><span className="absolute right-2 top-2.5 text-xs text-muted-foreground">%</span></div>
                          <p className="col-span-2 text-right font-mono text-sm font-semibold sm:col-span-1">{money(CONTRACT_VALUE * line.percent * p / 10000)}</p>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
                {activity.length > 0 && (
                  <Card>
                    <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Clock3 className="h-4 w-4 text-primary" /> Activity</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                      {activity.map((entry) => (<p key={entry} className="flex items-start gap-2 text-sm"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-state-approved" /> {entry}</p>))}
                    </CardContent>
                  </Card>
                )}
              </div>

              <div className="space-y-4">
                <Card data-sasha-target="demo-contract-totals">
                  <CardHeader><CardTitle className="text-base">Invoice totals</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Work billed this period</span><span className="font-mono">{money(totals.billed)}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Retainage held ({RETAINAGE_PERCENT}%)</span><span className="font-mono">−{money(totals.retainage)}</span></div>
                    <div className="flex justify-between gap-3 border-t border-border pt-2 font-semibold"><span>Amount due</span><span className="font-mono">{money(totals.due)}</span></div>
                    {!created && <Button data-sasha-target="demo-contract-create" className="mt-2 w-full gap-2" disabled={!period.start || !period.end || totals.billed <= 0}>Create draft invoice <Check className="h-4 w-4" /></Button>}
                    {created && status === 'draft' && <Button data-sasha-target="demo-contract-submit" className="mt-2 w-full gap-2"><Send className="h-4 w-4" /> Submit invoice</Button>}
                  </CardContent>
                </Card>
                {status !== 'draft' && (
                  <Card className="border-primary/30">
                    <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Building2 className="h-4 w-4 text-primary" /> General Contractor review</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                      {status === 'submitted' && <Button data-sasha-target="demo-contract-approve" className="w-full gap-2"><Check className="h-4 w-4" /> Approve invoice</Button>}
                      {status === 'approved' && <Button data-sasha-target="demo-contract-pay" className="w-full gap-2"><Wallet className="h-4 w-4" /> Record payment</Button>}
                      {status === 'paid' && <p className="flex items-center gap-2 text-sm font-medium text-state-approved"><CheckCircle2 className="h-4 w-4" /> Paid {money(totals.due)}</p>}
                    </CardContent>
                  </Card>
                )}
                {status === 'paid' && (
                  <Card data-sasha-target="demo-contract-finished" className="border-state-approved/40 bg-state-approved-bg">
                    <CardContent className="p-4">
                      <CheckCircle2 className="h-8 w-8 text-state-approved" />
                      <h2 className="mt-3 font-heading text-2xl font-semibold">Contract billed and paid</h2>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{money(totals.billed)} of {money(CONTRACT_VALUE)} billed to date. {money(totals.retainage)} retainage is held until closeout.</p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
