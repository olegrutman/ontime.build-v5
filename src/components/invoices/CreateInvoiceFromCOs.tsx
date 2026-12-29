import { InvoiceLineDescription } from './InvoiceLineDescription';
import { Textarea } from '@/components/ui/textarea';
import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Loader2, ArrowLeft, ArrowRight, FileText, MapPin, AlertTriangle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCoV4Flag } from '@/hooks/useCoV4Flag';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { CO_REASON_LABELS } from '@/types/changeOrder';
import type { COReasonCode } from '@/types/changeOrder';
import type { WoBilledInfo } from '@/lib/woProgressBillingData';
import { fixedProgressAmount } from '@/lib/woProgressBilling';
import type { EditableWoInvoice } from '@/lib/woInvoiceEdit';
import { BillingPeriodPicker, validateBillingPeriod } from './BillingPeriodPicker';
import { parseBillingDay } from '@/lib/billingPeriod';
import { format } from 'date-fns';
import { itemProgressAmount, EXTRAS_KEY } from '@/lib/woItemBilling';
import {
  type BillableOrder, type BillableOrders, type EligibleContract, type GeneratedInvoice,
  availableBillableOrders, chosenInvoiceContract, fmtInvoiceMoney, generateInvoiceLines, invoiceTables, invoiceTotals, invoicingRoleFor,
  isFixedProgressOrder, loadBillableOrders, loadInvoiceContracts, orderBillingSummary, saveOrderInvoice, startingContractId,
} from '@/lib/coInvoiceBuild';

interface CreateInvoiceFromCOsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onSuccess: () => void;
  isTM?: boolean | undefined;
  /** Draft invoice to edit in place; its own lines are released before re-billing. */
  editInvoice?: EditableWoInvoice | undefined;
}

type ApprovedCO = BillableOrder;
const fmtCurrency = fmtInvoiceMoney;

export function CreateInvoiceFromCOs({ open, onOpenChange, projectId, onSuccess, isTM = false, editInvoice }: CreateInvoiceFromCOsProps) {
  const { user, userOrgRoles } = useAuth();
  const currentOrgId = userOrgRoles[0]?.organization_id;
  const coV4 = useCoV4Flag();
  const tables = useMemo(() => invoiceTables(coV4), [coV4]);

  const [step, setStep] = useState<'select' | 'review'>('select');
  const [state, setState] = useState<BillableOrders | null>(null);
  const [percentById, setPercentById] = useState<Record<string, number>>({});
  const [workNoteById, setWorkNoteById] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [itemPct, setItemPct] = useState<Record<string, number>>({});
  const [itemNote, setItemNote] = useState<Record<string, string>>({});
  const [generated, setGenerated] = useState<GeneratedInvoice | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadVersion, setLoadVersion] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [retainagePercent, setRetainagePercent] = useState(0);
  const [periodStart, setPeriodStart] = useState<Date | undefined>(undefined);
  const [periodEnd, setPeriodEnd] = useState<Date | undefined>(undefined);
  const [periodConfirmed, setPeriodConfirmed] = useState(false);
  const [showPeriodWarning, setShowPeriodWarning] = useState(false);
  const periodError = validateBillingPeriod(periodStart, periodEnd, periodConfirmed);
  const [invoiceMode, setInvoiceMode] = useState<'per_co' | 'aggregate'>('per_co');
  const [eligibleContracts, setEligibleContracts] = useState<EligibleContract[]>([]);
  const [selectedContractId, setSelectedContractId] = useState<string>('');

  // Determine invoicing role from org type
  const invoicingRole = invoicingRoleFor(userOrgRoles[0]?.organization?.type as string | undefined);

  const billedMap = useMemo(() => state?.billed ?? new Map<string, WoBilledInfo>(), [state]);
  const billItems = state?.billItems ?? {};
  const legacyCoIds = state?.legacyCoIds ?? new Set<string>();
  const completedCoIds = state?.completedCoIds ?? new Set<string>();
  const lineItems = generated?.lines ?? [];

  // Fetch approved COs and existing billed CO IDs
  useEffect(() => {
    if (!open || !projectId || !currentOrgId) return;
    setStep('select');
    setSelectedIds(new Set());
    setPeriodStart(parseBillingDay(editInvoice?.periodStart));
    setPeriodEnd(parseBillingDay(editInvoice?.periodEnd));
    setPeriodConfirmed(!!(editInvoice?.periodStart && editInvoice?.periodEnd));
    setShowPeriodWarning(false);
    setPercentById({});
    setGenerated(null);

    (async () => {
      setLoading(true);
      setLoadError(null);
      setState(null);
      try {
        const loaded = await loadBillableOrders(supabase, { projectId, orgId: currentOrgId, role: invoicingRole, tables, editInvoice });
        setSelectedItems(new Set(loaded.start.selectedItems));
        setItemPct(loaded.start.itemPct);
        setItemNote(loaded.start.itemNote);
        if (editInvoice) {
          setSelectedIds(new Set(loaded.start.orderIds));
          setPercentById(loaded.start.percentById);
          setWorkNoteById(loaded.start.workNoteById);
          setRetainagePercent(loaded.start.retainagePercent);
        }
        setState(loaded);
      } catch (err: any) {
        const message = err?.message || 'Failed to load billable orders';
        setLoadError(message);
        toast.error(message);
      } finally {
        setLoading(false);
      }
    })();
  }, [open, projectId, currentOrgId, invoicingRole, loadVersion, editInvoice?.id]);

  // Load the upstream contracts this org can bill on, so duplicates are caught
  // BEFORE an invoice lands on the wrong contract.
  useEffect(() => {
    if (!open || !projectId || !currentOrgId) return;
    setSelectedContractId('');
    (async () => {
      const eligible = await loadInvoiceContracts(supabase, projectId, currentOrgId, invoicingRole);
      setEligibleContracts(eligible);
      setSelectedContractId(startingContractId(eligible, editInvoice?.contractId));
    })();
  }, [open, projectId, currentOrgId, invoicingRole]);

  const hasDuplicateContracts = eligibleContracts.length > 1;

  const isFixedProgress = (co: ApprovedCO) => !!state && isFixedProgressOrder(state, co);
  const summaryFor = (co: ApprovedCO) => orderBillingSummary(state ?? { role: invoicingRole, balances: new Map(), billed: new Map() }, co);
  const availableCOs = useMemo(() => (state ? availableBillableOrders(state) : []), [state]);

  function toggleCO(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleItem(key: string) {
    setSelectedItems(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  async function generateLineItems() {
    setLoading(true);
    try {
      if (!currentOrgId || !state) throw new Error('Your invoicing company could not be resolved.');
      setGenerated(await generateInvoiceLines(supabase, {
        state, orgId: currentOrgId, tables,
        selection: { orderIds: Array.from(selectedIds), selectedItems: Array.from(selectedItems), itemPct, itemNote, percentById, workNoteById, mode: invoiceMode },
      }));
      setStep('review');
    } catch (err: any) {
      toast.error(err.message || 'Failed to generate line items');
    } finally {
      setLoading(false);
    }
  }

  const { subtotal, retainageAmount, total } = invoiceTotals(lineItems, retainagePercent);

  async function handleSubmit() {
    if (!user || !currentOrgId || !state || !generated) return;
    if (periodError) {
      setShowPeriodWarning(true);
      toast.error(periodError);
      return;
    }
    setSubmitting(true);
    try {
      // The upstream contract this org bills on (TC → GC, FC → TC). When several
      // eligible contracts exist (duplicates), the user must pick one — never guess.
      const { contract, problem } = chosenInvoiceContract(eligibleContracts, selectedContractId);
      if (!contract) {
        toast.error(problem);
        setSubmitting(false);
        return;
      }
      await saveOrderInvoice(supabase, {
        projectId, userId: user.id, isTM, state, generated,
        orderIds: Array.from(selectedIds), contract,
        periodStart: format(periodStart!, 'yyyy-MM-dd'), periodEnd: format(periodEnd!, 'yyyy-MM-dd'),
        retainagePercent, editInvoice,
      });
      toast.success(editInvoice ? `Invoice ${editInvoice.invoiceNumber} updated` : isTM ? 'Invoice created from work orders' : 'Invoice created from change orders');
      onSuccess();
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to create invoice');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            {step === 'select' ? `Select ${isTM ? 'Work Orders' : 'Change Orders'}` : 'Review Invoice Line Items'}
          </DialogTitle>
        </DialogHeader>

        {step === 'select' && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Select {isTM ? 'work orders' : 'change orders'} available for billing. Crew hours appear here after subcontractor approval.
            </p>

            {(
              <div className="rounded-lg border p-3 bg-muted/30">
                <Label className="text-[0.7rem] uppercase tracking-wider text-muted-foreground font-semibold">
                  Invoice Mode
                </Label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setInvoiceMode('per_co')}
                    className={cn(
                      'p-2.5 rounded-lg border text-left transition-all',
                      invoiceMode === 'per_co'
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/40',
                    )}
                  >
                    <div className="text-xs font-semibold">{isTM ? 'Per-WO detail' : 'Per-CO detail'}</div>
                    <div className="text-[11px] text-muted-foreground">
                      One line per labor / material / equipment row.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvoiceMode('aggregate')}
                    className={cn(
                      'p-2.5 rounded-lg border text-left transition-all',
                      invoiceMode === 'aggregate'
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/40',
                    )}
                  >
                    <div className="text-xs font-semibold">Aggregate</div>
                    <div className="text-[11px] text-muted-foreground">
                      One line per CO and cost type (combined SOV style).
                    </div>
                  </button>
                </div>
              </div>
            )}

            {loadError ? (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="space-y-3">
                  <p className="text-sm">Billable orders could not be loaded: {loadError}</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => setLoadVersion(value => value + 1)}>
                    Retry loading orders
                  </Button>
                </AlertDescription>
              </Alert>
            ) : loading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : availableCOs.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground">
                No {isTM ? 'work orders' : 'change orders'} with billable items available.
              </div>
            ) : (
              <div className="space-y-2">
                {availableCOs.map(co => {
                  const selected = selectedIds.has(co.id);
                  return (
                    <div
                      key={co.id}
                      className={cn(
                        'rounded-lg border p-3 cursor-pointer transition-colors',
                        selected ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40',
                      )}
                      onClick={() => toggleCO(co.id)}
                    >
                      <div className="flex items-start gap-3">
                        <Checkbox checked={selected} className="mt-0.5" />
                        <div className="flex-1 min-w-0 space-y-1">
                          <p className="text-sm font-medium text-foreground">
                            {co.title ?? co.co_number ?? (isTM ? 'Untitled WO' : 'Untitled CO')}
                          </p>
                          <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
                            {co.reason && (
                              <span>{CO_REASON_LABELS[co.reason as COReasonCode]}</span>
                            )}
                            {co.location_tag && (
                              <span className="inline-flex items-center gap-0.5">
                                <MapPin className="h-3 w-3" />
                                {co.location_tag.split(' | ')[0]}
                              </span>
                            )}
                            <Badge variant="secondary" className="text-[10px]">
                              {co.pricing_type === 'fixed' ? 'Fixed' : co.pricing_type === 'tm' ? 'T&M' : 'NTE'}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              {co.completion_acknowledged_at ? 'Work complete' : 'Work in progress'}
                            </Badge>
                          </div>
                          {(() => {
                            const s = summaryFor(co);
                            if (s.limit <= 0) return null;
                            return (
                              <p className="text-xs font-mono text-muted-foreground">
                                {fmtCurrency(s.billed)} billed · {fmtCurrency(s.remaining)} remaining of {fmtCurrency(s.limit)}
                              </p>
                            );
                          })()}
                          {completedCoIds.has(co.id) && <Badge variant="outline">Completed items available</Badge>}
                          {selected && (billItems[co.id]?.length ?? 0) > 0 && (
                            <div className="mt-2 space-y-1.5 rounded-lg border bg-background p-2" onClick={e => e.stopPropagation()}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[0.7rem] uppercase tracking-wider font-semibold text-muted-foreground">Items to bill</span>
                                <button type="button" className="text-xs text-primary hover:underline shrink-0" onClick={() => {
                                  const keys = [...billItems[co.id]!.map(i => i.id), EXTRAS_KEY(co.id)];
                                  const all = keys.every(k => selectedItems.has(k));
                                  setSelectedItems(prev => { const n = new Set(prev); keys.forEach(k => all ? n.delete(k) : n.add(k)); return n; });
                                }}>{[...billItems[co.id]!.map(i => i.id), EXTRAS_KEY(co.id)].every(k => selectedItems.has(k)) ? 'Clear all' : 'Select all'}</button>
                              </div>
                              {billItems[co.id]!.map(item => {
                                const on = selectedItems.has(item.id);
                                const perItemPct = isFixedProgress(co) && !legacyCoIds.has(co.id) && !completedCoIds.has(co.id);
                                const left = Math.max(0, Math.round((item.value - item.billed) * 100) / 100);
                                const maxPct = item.value > 0 ? Math.round((left / item.value) * 10000) / 100 : 0;
                                const pct = itemPct[item.id] ?? 0;
                                return (
                                  <div key={item.id} className="rounded-md border px-2 py-1.5">
                                    <label className="flex items-start gap-2 cursor-pointer">
                                      <Checkbox checked={on} onCheckedChange={() => toggleItem(item.id)} className="mt-0.5 shrink-0" aria-label={`Bill ${item.name}`} />
                                      <span className="flex-1 min-w-0 text-sm break-words">{item.name}</span>
                                      {perItemPct && <span className="text-[11px] font-mono text-muted-foreground shrink-0">{fmtCurrency(left)} left</span>}
                                    </label>
                                    {on && perItemPct && (
                                      <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-6">
                                        <Label htmlFor={`ipct-${item.id}`} className="text-xs">Bill this period</Label>
                                        <Input id={`ipct-${item.id}`} type="number" min={0} max={maxPct} step={1} value={pct}
                                          onChange={e => setItemPct(p => ({ ...p, [item.id]: Math.min(maxPct, Math.max(0, Number(e.target.value) || 0)) }))}
                                          className="w-20 h-8" />
                                        <span className="text-xs text-muted-foreground">% of {fmtCurrency(item.value)} = <span className="font-mono text-foreground">{fmtCurrency(itemProgressAmount(item.value, pct, item.billed))}</span></span>
                                        <Textarea aria-label={`What was done on ${item.name} (optional)`} placeholder="What was done this period (optional)"
                                          value={itemNote[item.id] ?? ''} maxLength={500}
                                          onChange={e => setItemNote(p => ({ ...p, [item.id]: e.target.value }))}
                                          className="basis-full min-h-[52px] text-sm" />
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                              {!isFixedProgress(co) && (
                                <label className="flex items-start gap-2 rounded-md border px-2 py-1.5 cursor-pointer">
                                  <Checkbox checked={selectedItems.has(EXTRAS_KEY(co.id))} onCheckedChange={() => toggleItem(EXTRAS_KEY(co.id))} className="mt-0.5 shrink-0" aria-label="Bill materials and equipment" />
                                  <span className="flex-1 text-sm">Materials &amp; equipment</span>
                                </label>
                              )}
                            </div>
                          )}
                          {selected && isFixedProgress(co) && !completedCoIds.has(co.id) && (legacyCoIds.has(co.id) || !(billItems[co.id]?.length)) && (() => {
                            const s = summaryFor(co);
                            const value = s.limit;
                            const available = Math.max(0, s.remaining - (billedMap.get(co.id)?.draft ?? 0));
                            const maxPct = value > 0 ? Math.round((available / value) * 10000) / 100 : 0;
                            const pct = percentById[co.id] ?? (co.completion_acknowledged_at ? maxPct : 0);
                            return (
                              <div className="flex flex-wrap items-center gap-2 pt-1" onClick={e => e.stopPropagation()}>
                                <Label htmlFor={`pct-${co.id}`} className="text-xs">Bill this period</Label>
                                <Input
                                  id={`pct-${co.id}`}
                                  type="number" min={0} max={maxPct} step={1}
                                  value={pct}
                                  onChange={e => setPercentById(p => ({ ...p, [co.id]: Math.min(maxPct, Math.max(0, Number(e.target.value) || 0)) }))}
                                  className="w-20 h-8"
                                />
                                <span className="text-xs text-muted-foreground">% of price = <span className="font-mono text-foreground">{fmtCurrency(fixedProgressAmount(value, pct, s.billed + (billedMap.get(co.id)?.draft ?? 0)))}</span></span>
                                <Textarea
                                  aria-label="What was done (optional)"
                                  placeholder="What was done this period (optional)"
                                  value={workNoteById[co.id] ?? ''}
                                  maxLength={500}
                                  onChange={e => setWorkNoteById(p => ({ ...p, [co.id]: e.target.value }))}
                                  className="basis-full min-h-[60px] text-sm"
                                />
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button
                onClick={generateLineItems}
                disabled={selectedIds.size === 0 || loading}
                className="gap-1.5"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                Review ({selectedIds.size})
              </Button>
            </div>
          </div>
        )}

        {step === 'review' && (
          <div className="space-y-4">
            <Button variant="ghost" size="sm" onClick={() => setStep('select')} className="gap-1 -ml-2">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to selection
            </Button>

            {hasDuplicateContracts && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="space-y-2">
                  <p className="text-sm">
                    This project has {eligibleContracts.length} contracts between your organization
                    and the same upstream party. Pick the contract this invoice belongs to — billing
                    the wrong one will corrupt contract totals.
                  </p>
                  <Select value={selectedContractId} onValueChange={setSelectedContractId}>
                    <SelectTrigger className="bg-background text-foreground">
                      <SelectValue placeholder="Select contract to bill on" />
                    </SelectTrigger>
                    <SelectContent>
                      {eligibleContracts.map(c => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.from_org_name ?? '—'} → {c.to_org_name ?? c.to_role} · {fmtCurrency(c.contract_sum)} · created {new Date(c.created_at).toLocaleDateString()}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </AlertDescription>
              </Alert>
            )}

            {!hasDuplicateContracts && eligibleContracts.length === 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription className="text-sm">
                  No upstream contract found for your organization on this project. An invoice can't
                  be created until a contract exists.
                </AlertDescription>
              </Alert>
            )}



            {lineItems.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No billable items found in selected change orders.
              </p>
            ) : (
              <>
                <div className="rounded-lg border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/30">
                        <th className="text-left px-3 py-2 text-[0.68rem] uppercase tracking-wide text-muted-foreground font-medium">Description</th>
                        <th className="text-left px-3 py-2 text-[0.68rem] uppercase tracking-wide text-muted-foreground font-medium w-16">Type</th>
                        <th className="text-right px-3 py-2 text-[0.68rem] uppercase tracking-wide text-muted-foreground font-medium w-28">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lineItems.map((li, i) => (
                        <tr key={i} className="border-b last:border-0 hover:bg-muted/20">
                          <td className="px-3 py-2 text-foreground"><InvoiceLineDescription text={li.description} /></td>
                          <td className="px-3 py-2">
                            <Badge variant="outline" className="text-[10px] capitalize">{li.type}</Badge>
                          </td>
                          <td className="px-3 py-2 text-right font-medium tabular-nums">{fmtCurrency(li.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Label className="text-sm">Billing period</Label>
                    {!periodConfirmed && (
                      <span className="text-[10px] uppercase tracking-wide text-destructive">Required</span>
                    )}
                  </div>
                  <BillingPeriodPicker
                    periodStart={periodStart}
                    periodEnd={periodEnd}
                    confirmed={periodConfirmed}
                    showRequiredWarning={showPeriodWarning}
                    onChange={(st, en, confirmed) => {
                      setPeriodStart(st);
                      setPeriodEnd(en);
                      setPeriodConfirmed(confirmed && Boolean(st && en));
                      if (confirmed) setShowPeriodWarning(false);
                    }}
                  />
                  {periodError && periodConfirmed && (
                    <p className="text-xs text-destructive">{periodError}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <Label htmlFor="retainage" className="text-sm whitespace-nowrap">Retainage %</Label>
                    <Input
                      id="retainage"
                      type="number"
                      min={0}
                      max={100}
                      value={retainagePercent}
                      onChange={e => setRetainagePercent(Number(e.target.value) || 0)}
                      className="w-24"
                    />
                  </div>

                  <div className="rounded-lg bg-muted/30 p-3 space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span className="font-medium tabular-nums">{fmtCurrency(subtotal)}</span>
                    </div>
                    {retainagePercent > 0 && (
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Retainage ({retainagePercent}%)</span>
                        <span className="font-medium tabular-nums text-destructive">-{fmtCurrency(retainageAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm border-t pt-1.5">
                      <span className="font-semibold">Total</span>
                      <span className="font-bold tabular-nums">{fmtCurrency(total)}</span>
                    </div>
                  </div>
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button
                onClick={handleSubmit}
                disabled={submitting || lineItems.length === 0 || !selectedContractId || (!!periodError && periodConfirmed)}
                className="gap-1.5"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                {editInvoice ? 'Save changes' : 'Create Invoice'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
