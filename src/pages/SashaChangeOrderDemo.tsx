import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  FileText,
  Hammer,
  LockKeyhole,
  MapPin,
  Package,
  Plus,
  Send,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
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

const SAMPLE_ORDER_ID = 'demo-sasha-change-order';
const SAMPLE_ORDER_NUMBER = 'CO-DEMO-001';

const INITIAL_FORM = {
  title: '',
  location: '',
  scope: '',
  labor: '',
  materials: '',
  equipment: '',
};

type DemoStage = 'list' | 'builder' | 'detail';
type DemoStatus = 'draft' | 'submitted' | 'approved';

function money(value: number): string {
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export default function SashaChangeOrderDemo() {
  const { demoRole, store, addWorkOrder, updateWorkOrderStatus, switchRole } = useDemo();
  const { activeGuide, currentStep, mode, isPlaying, demoRunId } = useSashaGuide();
  const [stage, setStage] = useState<DemoStage>('list');
  const [status, setStatus] = useState<DemoStatus>('draft');
  const [form, setForm] = useState(INITIAL_FORM);
  const [activity, setActivity] = useState<string[]>([]);
  const createdRef = useRef(false);
  const submittedRef = useRef(false);
  const approvedRef = useRef(false);

  const project = getDemoProjectById('demo-proj-1');
  const totals = useMemo(() => {
    const labor = Number(form.labor) || 0;
    const materials = Number(form.materials) || 0;
    const equipment = Number(form.equipment) || 0;
    return { labor, materials, equipment, grand: labor + materials + equipment };
  }, [form.labor, form.materials, form.equipment]);
  const formRef = useRef(form);
  const totalsRef = useRef(totals);
  formRef.current = form;
  totalsRef.current = totals;

  useEffect(() => {
    setStage('list');
    setStatus('draft');
    setForm(INITIAL_FORM);
    setActivity([]);
    createdRef.current = false;
    submittedRef.current = false;
    approvedRef.current = false;
  }, [demoRunId]);

  useEffect(() => {
    if (
      activeGuide?.id !== 'complete-change-order-test-drive' ||
      mode !== 'demo' ||
      !isPlaying ||
      !currentStep?.demoAction ||
      !currentStep.action
    ) return;

    let cancelled = false;
    const timers = new Set<number>();
    const action: SashaGuideAction = currentStep.demoAction;
    const wait = (milliseconds: number) => new Promise<void>((resolve) => {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        resolve();
      }, milliseconds);
      timers.add(timer);
    });
    const typeText = async (value: string, update: (value: string) => void) => {
      update('');
      for (let index = 1; index <= value.length; index += 1) {
        if (cancelled) return;
        update(value.slice(0, index));
        await wait(18);
      }
    };

    const performAction = async () => {
      await wait(850);
      if (cancelled) return;

      switch (action) {
        case 'demo-order-opened':
          setStage('builder');
          break;
        case 'demo-order-described':
          await typeText('Widen the kitchen and dining room opening', (title) => {
            setForm((previous) => ({ ...previous, title }));
          });
          break;
        case 'demo-order-located':
          await typeText('Main House · Level 1 · Kitchen and dining room', (location) => {
            setForm((previous) => ({ ...previous, location }));
          });
          break;
        case 'demo-order-scoped':
          await typeText(
            'Remove the marked wall section, install the designed support beam, and patch the affected drywall, trim, and paint.',
            (scope) => setForm((previous) => ({ ...previous, scope })),
          );
          break;
        case 'demo-order-pricing-selected':
          // Fixed price is the visible, preselected choice; this pause demonstrates the decision.
          await wait(500);
          break;
        case 'demo-order-routed':
          // Summit Builders is the visible upstream recipient in this isolated project.
          await wait(500);
          break;
        case 'demo-order-created': {
          if (!createdRef.current) {
            createdRef.current = true;
            addWorkOrder({
              id: SAMPLE_ORDER_ID,
              project_id: 'demo-proj-1',
              title: formRef.current.title,
              description: formRef.current.scope,
              status: 'draft',
              pricing_mode: 'fixed',
              work_type: 'change_order',
              created_at: new Date().toISOString(),
              final_price: null,
              labor_total: null,
              material_total: null,
            }, {
              id: SAMPLE_ORDER_ID,
              location: formRef.current.location,
              work_type_label: 'Fixed-price change order',
              checklist: [
                { label: 'Scope and location recorded', done: true },
                { label: 'Pricing entered', done: false },
                { label: 'Submitted for review', done: false },
                { label: 'General Contractor approval', done: false },
              ],
            });
            setActivity(['Draft created by the Subcontractor']);
          }
          setStage('detail');
          setStatus('draft');
          break;
        }
        case 'demo-order-labor-priced':
          await typeText('2400.00', (labor) => setForm((previous) => ({ ...previous, labor })));
          break;
        case 'demo-order-material-priced':
          await typeText('650.00', (materials) => setForm((previous) => ({ ...previous, materials })));
          break;
        case 'demo-order-equipment-priced':
          await typeText('200.00', (equipment) => setForm((previous) => ({ ...previous, equipment })));
          break;
        case 'demo-order-submitted':
          if (!submittedRef.current) {
            submittedRef.current = true;
            updateWorkOrderStatus(SAMPLE_ORDER_ID, 'submitted', {
              final_price: totalsRef.current.grand,
              labor_total: totalsRef.current.labor,
              material_total: totalsRef.current.materials,
            });
            setActivity((previous) => [...previous, 'Submitted to the General Contractor for review']);
          }
          setStatus('submitted');
          switchRole('GC');
          break;
        case 'demo-order-reviewed':
          await wait(1400);
          break;
        case 'demo-order-approved':
          if (!approvedRef.current) {
            approvedRef.current = true;
            updateWorkOrderStatus(SAMPLE_ORDER_ID, 'approved', {
              final_price: totalsRef.current.grand,
              labor_total: totalsRef.current.labor,
              material_total: totalsRef.current.materials,
            });
            setActivity((previous) => [...previous, `Approved by the General Contractor · ${money(totalsRef.current.grand)}`]);
          }
          setStatus('approved');
          break;
        default:
          return;
      }

      if (!cancelled) emitSashaGuideAction(currentStep.action!);
    };

    void performAction().catch((error: unknown) => {
      console.error('Sasha test drive action failed', error);
      if (!cancelled) toast.error('Sasha could not complete this sample step. Replay the test drive to try again.');
    });

    return () => {
      cancelled = true;
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, [activeGuide?.id, addWorkOrder, currentStep, demoRunId, isPlaying, mode, switchRole, updateWorkOrderStatus]);

  const sampleOrder = store.workOrders.find((order) => order.id === SAMPLE_ORDER_ID);
  const statusLabel = status === 'approved' ? 'Approved' : status === 'submitted' ? 'Awaiting review' : 'Draft';
  const roleLabel = demoRole === 'GC' ? 'General Contractor' : 'Subcontractor';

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
            <p className="text-xs leading-relaxed text-muted-foreground">Sasha enters and saves this demonstration only in the local test workspace. No live customer record is changed.</p>
          </div>
        </div>

        {stage === 'list' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-heading text-3xl font-semibold">Change Orders</h1>
                <p className="text-sm text-muted-foreground">Scope, pricing, review, and approval in one place.</p>
              </div>
              <Button data-sasha-target="demo-order-new" className="gap-2" onClick={() => setStage('builder')}>
                <Plus className="h-4 w-4" /> New Change Order
              </Button>
            </div>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Project orders</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {store.workOrders.filter((order) => order.project_id === 'demo-proj-1').slice(0, 4).map((order) => (
                  <div key={order.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{order.title}</p>
                      <p className="text-xs capitalize text-muted-foreground">{order.pricing_mode.replace(/_/g, ' ')}</p>
                    </div>
                    <Badge variant="secondary" className="shrink-0 capitalize">{order.status.replace(/_/g, ' ')}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </section>
        )}

        {stage === 'builder' && (
          <section className="mx-auto max-w-3xl space-y-4">
            <Button variant="ghost" size="sm" className="gap-2" onClick={() => setStage('list')}>
              <ArrowLeft className="h-4 w-4" /> Change Orders
            </Button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">New sample order</p>
              <h1 className="font-heading text-3xl font-semibold">Describe the change</h1>
              <p className="mt-1 text-sm text-muted-foreground">Scope and routing come first. Pricing is added after the draft is created.</p>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base"><FileText className="h-4 w-4 text-primary" /> What changed?</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="demo-order-title" className="text-sm font-medium">Short title</label>
                  <Input
                    id="demo-order-title"
                    data-sasha-target="demo-order-title"
                    value={form.title}
                    onChange={(event) => setForm((previous) => ({ ...previous, title: event.target.value }))}
                    placeholder="Example: Widen a room opening"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="demo-order-location" className="text-sm font-medium">Location</label>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="demo-order-location"
                      data-sasha-target="demo-order-location"
                      className="pl-9"
                      value={form.location}
                      onChange={(event) => setForm((previous) => ({ ...previous, location: event.target.value }))}
                      placeholder="Building, level, and room"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label htmlFor="demo-order-scope" className="text-sm font-medium">Scope of work</label>
                  <Textarea
                    id="demo-order-scope"
                    data-sasha-target="demo-order-scope"
                    className="min-h-28"
                    value={form.scope}
                    onChange={(event) => setForm((previous) => ({ ...previous, scope: event.target.value }))}
                    placeholder="Describe only the work required by this change"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">How will this be priced?</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  data-sasha-target="demo-order-fixed"
                  className="rounded-xl border-2 border-primary bg-primary/5 p-3 text-left"
                >
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold">Fixed price <CheckCircle2 className="h-4 w-4 text-primary" /></span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">One agreed amount for the defined scope.</span>
                </button>
                <div className="rounded-xl border border-border p-3">
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold">T&amp;M <Circle className="h-4 w-4 text-muted-foreground" /></span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Approved hours and actual costs as work continues.</span>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold">Not to exceed <Circle className="h-4 w-4 text-muted-foreground" /></span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">T&amp;M billing with an agreed maximum.</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base"><Building2 className="h-4 w-4 text-primary" /> Who reviews this order?</CardTitle>
              </CardHeader>
              <CardContent>
                <button
                  type="button"
                  data-sasha-target="demo-order-routing"
                  className="flex w-full items-center gap-3 rounded-xl border-2 border-primary bg-primary/5 p-3 text-left"
                >
                  <Building2 className="h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">Summit Builders</span>
                    <span className="block text-xs text-muted-foreground">General Contractor · directly upstream</span>
                  </span>
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                </button>
              </CardContent>
            </Card>

            <Card className="border-primary/25">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold">Ready to create the draft</p>
                  <p className="text-xs text-muted-foreground">Labor, materials, and equipment are priced on the next screen.</p>
                </div>
                <Button
                  data-sasha-target="demo-order-create"
                  disabled={!form.title.trim() || !form.location.trim() || !form.scope.trim()}
                  className="shrink-0 gap-2"
                >
                  Create draft order <Check className="h-4 w-4" />
                </Button>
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
                    <Badge className="bg-background/15 text-background hover:bg-background/15">{SAMPLE_ORDER_NUMBER}</Badge>
                    <Badge className="bg-background/15 text-background hover:bg-background/15">Fixed price</Badge>
                    <Badge className="bg-background/15 text-background hover:bg-background/15">{statusLabel}</Badge>
                  </div>
                  <h1 className="mt-3 font-heading text-2xl font-semibold sm:text-3xl">{form.title}</h1>
                  <p className="mt-2 flex items-start gap-2 text-sm text-primary-foreground/80"><MapPin className="mt-0.5 h-4 w-4 shrink-0" /> {form.location}</p>
                </div>
                <div className="shrink-0 lg:text-right">
                  <p className="text-xs uppercase tracking-wider text-primary-foreground/70">Requested amount</p>
                  <p className="font-mono text-3xl font-semibold">{money(totals.grand)}</p>
                </div>
              </div>
            </div>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base"><Wrench className="h-4 w-4 text-primary" /> Scope of work</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-muted-foreground">{form.scope}</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Price the order</CardTitle>
                    <p className="text-xs text-muted-foreground">Each cost category stays visible in the requested total.</p>
                  </CardHeader>
                  <CardContent className="grid gap-3 sm:grid-cols-3">
                    {([
                      { key: 'labor' as const, label: 'Labor', target: 'demo-order-labor', icon: Hammer },
                      { key: 'materials' as const, label: 'Materials', target: 'demo-order-material', icon: Package },
                      { key: 'equipment' as const, label: 'Equipment', target: 'demo-order-equipment', icon: Wrench },
                    ]).map(({ key, label, target, icon: Icon }) => (
                      <div key={key} className="space-y-2 rounded-xl border border-border p-3">
                        <label htmlFor={target} className="flex items-center gap-2 text-sm font-medium"><Icon className="h-4 w-4 text-primary" /> {label}</label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-sm text-muted-foreground">$</span>
                          <Input
                            id={target}
                            data-sasha-target={target}
                            inputMode="decimal"
                            className="pl-7 font-mono"
                            value={form[key]}
                            readOnly={status !== 'draft'}
                            onChange={(event) => setForm((previous) => ({ ...previous, [key]: event.target.value }))}
                            placeholder="0.00"
                          />
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Clock3 className="h-4 w-4 text-primary" /> Activity</CardTitle></CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {activity.map((entry, index) => (
                        <div key={entry} className="flex items-start gap-3 text-sm">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-state-approved" />
                          <div><p>{entry}</p><p className="text-xs text-muted-foreground">Test activity · step {index + 1}</p></div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-4">
                {status === 'draft' && (
                  <Card>
                    <CardHeader><CardTitle className="text-base">Next action</CardTitle></CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-sm text-muted-foreground">Check the scope and {money(totals.grand)} request, then send it to the General Contractor.</p>
                      <Button data-sasha-target="demo-order-submit" className="w-full gap-2" disabled={totals.grand <= 0}>
                        <Send className="h-4 w-4" /> Submit for review
                      </Button>
                    </CardContent>
                  </Card>
                )}

                {status !== 'draft' && (
                  <Card data-sasha-target="demo-order-review" className="border-primary/30">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base"><Building2 className="h-4 w-4 text-primary" /> General Contractor review</CardTitle>
                      <p className="text-xs text-muted-foreground">The same order, now from the reviewing company’s side.</p>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="rounded-xl bg-muted/60 p-3">
                        <div className="flex items-center justify-between gap-3 text-sm"><span className="text-muted-foreground">Scope</span><span className="font-medium">1 change</span></div>
                        <div className="mt-2 flex items-center justify-between gap-3 text-sm"><span className="text-muted-foreground">Requested</span><span className="font-mono font-semibold">{money(totals.grand)}</span></div>
                      </div>
                      {status === 'submitted' ? (
                        <>
                          <p className="flex items-center gap-2 text-xs text-muted-foreground"><LockKeyhole className="h-3.5 w-3.5" /> Pricing is locked during review.</p>
                          <Button data-sasha-target="demo-order-approve" className="w-full gap-2">
                            <Check className="h-4 w-4" /> Approve change order
                          </Button>
                        </>
                      ) : (
                        <p className="flex items-center gap-2 text-sm font-medium text-state-approved"><CheckCircle2 className="h-4 w-4" /> Approved just now</p>
                      )}
                    </CardContent>
                  </Card>
                )}

                {status === 'approved' && (
                  <Card data-sasha-target="demo-order-finished" className="border-state-approved/40 bg-state-approved-bg">
                    <CardContent className="p-4">
                      <CheckCircle2 className="h-8 w-8 text-state-approved" />
                      <h2 className="mt-3 font-heading text-2xl font-semibold">Approved from start to finish</h2>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{SAMPLE_ORDER_NUMBER} is approved for {money(totals.grand)}. Its scope, price, submission, and decision remain together.</p>
                      <div className="mt-4 rounded-xl border border-state-approved/25 bg-card p-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-state-approved">Ready for the next phase</p>
                        <p className="mt-1 text-sm">Complete the work, then bill the approved amount through the normal invoice flow.</p>
                      </div>
                      {sampleOrder && <p className="mt-3 text-xs text-muted-foreground">Saved test status: {sampleOrder.status}</p>}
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
