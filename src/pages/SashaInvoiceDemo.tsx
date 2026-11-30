import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Building2, CalendarDays, Check, CheckCircle2, Clock3, FileText, LockKeyhole, Plus, Send, ShieldCheck, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { OntimeLogo } from '@/components/ui/OntimeLogo';
import { useDemo } from '@/contexts/DemoContext';
import { getDemoProjectById } from '@/data/demoData';
import { useSashaGuide } from '@/hooks/useSashaGuide';
import { emitSashaGuideAction } from '@/lib/sashaGuideActions';
import type { SashaGuideAction } from '@/types/sashaGuide';

const ORDER_NUMBER = 'CO-DEMO-001';
const ORDER_TITLE = 'Widen the kitchen and dining room opening';
const ORDER_VALUE = 3250;
const INVOICE_NUMBER = 'INV-DEMO-001';

type Stage = 'list' | 'builder' | 'detail';
type Status = 'draft' | 'submitted' | 'approved' | 'paid';
const INITIAL = { selected: false, start: '', end: '', percent: '', note: '' };

function money(value: number): string {
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function invoiceDemoAmount(percent: string): number {
  const p = Math.min(Math.max(Number(percent) || 0, 0), 100);
  return Math.round(ORDER_VALUE * p) / 100;
}

export default function SashaInvoiceDemo() {
  const { demoRole, switchRole } = useDemo();
  const { activeGuide, currentStep, mode, isPlaying, demoRunId } = useSashaGuide();
  const [stage, setStage] = useState<Stage>('list');
  const [status, setStatus] = useState<Status>('draft');
  const [form, setForm] = useState(INITIAL);
  const [activity, setActivity] = useState<string[]>([]);
  const project = getDemoProjectById('demo-proj-1');
  const amount = invoiceDemoAmount(form.percent);
  const remaining = ORDER_VALUE - amount;
  const amountRef = useRef(amount);
  amountRef.current = amount;

  useEffect(() => {
    setStage('list'); setStatus('draft'); setForm(INITIAL); setActivity([]);
  }, [demoRunId]);

  useEffect(() => {
    if (activeGuide?.id !== 'complete-invoice-test-drive' || mode !== 'demo' || !isPlaying || !currentStep?.demoAction || !currentStep.action) return;
    let cancelled = false;
    const timers = new Set<number>();
    const action: SashaGuideAction = currentStep.demoAction;
    const wait = (ms: number) => new Promise<void>((resolve) => {
      const t = window.setTimeout(() => { timers.delete(t); resolve(); }, ms);
      timers.add(t);
    });
    const typeText = async (value: string, update: (v: string) => void) => {
      for (let i = 1; i <= value.length; i += 1) {
        if (cancelled) return;
        update(value.slice(0, i));
        await wait(18);
      }
    };
    const log = (entry: string) => setActivity((prev) => (prev.includes(entry) ? prev : [...prev, entry]));

    const run = async () => {
      await wait(850);
      if (cancelled) return;
      switch (action) {
        case 'demo-invoice-opened': setStage('builder'); break;
        case 'demo-invoice-source-selected': setForm((p) => ({ ...p, selected: true })); break;
        case 'demo-invoice-period-set':
          setForm((p) => ({ ...p, start: '2026-11-01' })); await wait(400);
          setForm((p) => ({ ...p, end: '2026-11-25' })); break;
        case 'demo-invoice-progress-set':
          await typeText('50', (percent) => setForm((p) => ({ ...p, percent }))); break;
        case 'demo-invoice-work-described':
          await typeText('Removed the wall section and installed the support beam. Drywall patch and paint remain.', (note) => setForm((p) => ({ ...p, note }))); break;
        case 'demo-invoice-created':
          setStage('detail'); setStatus('draft'); log('Draft created by the Subcontractor'); break;
        case 'demo-invoice-submitted':
          setStatus('submitted'); log('Submitted to the General Contractor'); switchRole('GC'); break;
        case 'demo-invoice-reviewed': await wait(1400); break;
        case 'demo-invoice-approved':
          setStatus('approved'); log(`Approved by the General Contractor · ${money(amountRef.current)}`); break;
        case 'demo-invoice-paid':
          setStatus('paid'); log(`Payment recorded · ${money(amountRef.current)}`); break;
        default: return;
      }
      if (!cancelled) emitSashaGuideAction(currentStep.action!);
    };
    void run().catch((error: unknown) => {
      console.error('Sasha invoice test drive action failed', error);
      if (!cancelled) toast.error('Sasha could not complete this sample step. Replay the test drive to try again.');
    });
    return () => { cancelled = true; timers.forEach((t) => window.clearTimeout(t)); timers.clear(); };
  }, [activeGuide?.id, currentStep, demoRunId, isPlaying, mode, switchRole]);

  const roleLabel = demoRole === 'GC' ? 'General Contractor' : 'Subcontractor';
  const statusLabel = { draft: 'Draft', submitted: 'Awaiting approval', approved: 'Approved', paid: 'Paid' }[status];
  const canCreate = form.selected && !!form.start && !!form.end && amount > 0;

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

      <main className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-3 sm:items-center">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary sm:mt-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">A complete sample, safely separated</p>
            <p className="text-xs leading-relaxed text-muted-foreground">Sasha bills only sample work in this test workspace. No live invoice, contract or payment is changed.</p>
          </div>
        </div>

        {stage === 'list' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-heading text-3xl font-semibold">Invoices</h1>
                <p className="text-sm text-muted-foreground">Bill approved work upstream, period by period.</p>
              </div>
              <Button data-sasha-target="demo-invoice-new" className="gap-2" onClick={() => setStage('builder')}>
                <Plus className="h-4 w-4" /> New Invoice
              </Button>
            </div>
            <Card>
              <CardHeader><CardTitle className="text-base">Ready to bill</CardTitle></CardHeader>
              <CardContent>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{ORDER_NUMBER} · {ORDER_TITLE}</p>
                    <p className="text-xs text-muted-foreground">Approved · Fixed price · nothing billed yet</p>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-semibold">{money(ORDER_VALUE)}</span>
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {stage === 'builder' && (
          <section className="mx-auto max-w-3xl space-y-4">
            <Button variant="ghost" size="sm" className="gap-2" onClick={() => setStage('list')}><ArrowLeft className="h-4 w-4" /> Invoices</Button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">New sample invoice</p>
              <h1 className="font-heading text-3xl font-semibold">Bill approved work</h1>
              <p className="mt-1 text-sm text-muted-foreground">Billed to Summit Builders, the General Contractor directly upstream.</p>
            </div>

            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2 text-base"><FileText className="h-4 w-4 text-primary" /> What are you billing?</CardTitle></CardHeader>
              <CardContent>
                <button type="button" data-sasha-target="demo-invoice-source"
                  onClick={() => setForm((p) => ({ ...p, selected: !p.selected }))}
                  className={`flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left ${form.selected ? 'border-primary bg-primary/5' : 'border-border'}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{ORDER_NUMBER} · {ORDER_TITLE}</span>
                    <span className="block text-xs text-muted-foreground">Approved {money(ORDER_VALUE)} · billed to date $0.00</span>
                  </span>
                  {form.selected ? <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" /> : <span className="h-5 w-5 shrink-0 rounded-full border border-border" />}
                </button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2 text-base"><CalendarDays className="h-4 w-4 text-primary" /> Billing period</CardTitle></CardHeader>
              <CardContent data-sasha-target="demo-invoice-period" className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="demo-invoice-start" className="text-sm font-medium">From</label>
                  <Input id="demo-invoice-start" type="date" value={form.start} onChange={(e) => setForm((p) => ({ ...p, start: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <label htmlFor="demo-invoice-end" className="text-sm font-medium">To</label>
                  <Input id="demo-invoice-end" type="date" value={form.end} onChange={(e) => setForm((p) => ({ ...p, end: e.target.value }))} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Progress this period</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-end">
                  <div className="space-y-2">
                    <label htmlFor="demo-invoice-progress" className="text-sm font-medium">Percent complete</label>
                    <div className="relative">
                      <Input id="demo-invoice-progress" data-sasha-target="demo-invoice-progress" inputMode="decimal" className="pr-8 font-mono" placeholder="0"
                        value={form.percent} onChange={(e) => setForm((p) => ({ ...p, percent: e.target.value }))} />
                      <span className="absolute right-3 top-2.5 text-sm text-muted-foreground">%</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/60 p-3 text-sm">
                    <div><p className="text-xs text-muted-foreground">This invoice</p><p className="font-mono font-semibold">{money(amount)}</p></div>
                    <div><p className="text-xs text-muted-foreground">Left to bill</p><p className="font-mono font-semibold">{money(remaining)}</p></div>
                  </div>
                </div>
                <div className="space-y-2">
                  <label htmlFor="demo-invoice-work" className="text-sm font-medium">Work done this period <span className="font-normal text-muted-foreground">(optional)</span></label>
                  <Textarea id="demo-invoice-work" data-sasha-target="demo-invoice-work" className="min-h-24" placeholder="What was completed this period"
                    value={form.note} onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))} />
                </div>
              </CardContent>
            </Card>

            <Card className="border-primary/25">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold">Ready to create the draft</p>
                  <p className="text-xs text-muted-foreground">Drafts stay editable and are not billed until submitted.</p>
                </div>
                <Button data-sasha-target="demo-invoice-create" disabled={!canCreate} className="shrink-0 gap-2">Create draft invoice <Check className="h-4 w-4" /></Button>
              </CardContent>
            </Card>
          </section>
        )}

        {stage === 'detail' && (
          <section className="space-y-4">
            <div className="overflow-hidden rounded-2xl bg-primary text-primary-foreground">
              <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-white/15 text-white hover:bg-white/15">{INVOICE_NUMBER}</Badge>
                    <Badge className="bg-white/15 text-white hover:bg-white/15">{statusLabel}</Badge>
                  </div>
                  <h1 className="mt-3 font-heading text-2xl font-semibold sm:text-3xl">To Summit Builders</h1>
                  <p className="mt-2 flex items-center gap-2 text-sm text-white/80"><CalendarDays className="h-4 w-4 shrink-0" /> Nov 1 – Nov 25, 2026</p>
                </div>
                <div className="shrink-0 lg:text-right">
                  <p className="text-xs uppercase tracking-wider text-white/70">Invoice amount</p>
                  <p className="font-mono text-3xl font-semibold">{money(amount)}</p>
                </div>
              </div>
            </div>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-4">
                <Card>
                  <CardHeader><CardTitle className="text-base">Billed items</CardTitle></CardHeader>
                  <CardContent>
                    <div className="rounded-xl border border-border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 text-sm font-bold">{ORDER_NUMBER} · {ORDER_TITLE}</p>
                        <span className="shrink-0 font-mono text-sm font-semibold">{money(amount)}</span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{form.percent}% of {money(ORDER_VALUE)} · {money(remaining)} left to bill</p>
                      {form.note && (
                        <p className="mt-2 text-sm"><span className="font-bold">Work done: </span><span className="rounded bg-primary/10 px-1">{form.note}</span></p>
                      )}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Clock3 className="h-4 w-4 text-primary" /> Activity</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    {activity.map((entry, index) => (
                      <div key={entry} className="flex items-start gap-3 text-sm">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-state-approved" />
                        <div><p>{entry}</p><p className="text-xs text-muted-foreground">Test activity · step {index + 1}</p></div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-4">
                {status === 'draft' && (
                  <Card>
                    <CardHeader><CardTitle className="text-base">Next action</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-sm text-muted-foreground">Check the period and {money(amount)} amount, then send it to the General Contractor.</p>
                      <Button data-sasha-target="demo-invoice-submit" className="w-full gap-2"><Send className="h-4 w-4" /> Submit invoice</Button>
                    </CardContent>
                  </Card>
                )}
                {status !== 'draft' && (
                  <Card data-sasha-target="demo-invoice-review" className="border-primary/30">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base"><Building2 className="h-4 w-4 text-primary" /> General Contractor review</CardTitle>
                      <p className="text-xs text-muted-foreground">The same invoice, now from the receiving company’s side.</p>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {status === 'submitted' && (
                        <>
                          <p className="flex items-center gap-2 text-xs text-muted-foreground"><LockKeyhole className="h-3.5 w-3.5" /> The amount is locked during review.</p>
                          <Button data-sasha-target="demo-invoice-approve" className="w-full gap-2"><Check className="h-4 w-4" /> Approve invoice</Button>
                        </>
                      )}
                      {status === 'approved' && (
                        <Button data-sasha-target="demo-invoice-pay" className="w-full gap-2"><Wallet className="h-4 w-4" /> Mark as paid</Button>
                      )}
                      {status === 'paid' && (
                        <p className="flex items-center gap-2 text-sm font-medium text-state-approved"><CheckCircle2 className="h-4 w-4" /> Paid just now</p>
                      )}
                    </CardContent>
                  </Card>
                )}
                {status === 'paid' && (
                  <Card data-sasha-target="demo-invoice-finished" className="border-state-approved/40 bg-state-approved-bg">
                    <CardContent className="p-4">
                      <CheckCircle2 className="h-8 w-8 text-state-approved" />
                      <h2 className="mt-3 font-heading text-2xl font-semibold">Billed and paid</h2>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{INVOICE_NUMBER} for {money(amount)} is paid. {money(remaining)} of {ORDER_NUMBER} is still available for the next billing period.</p>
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
