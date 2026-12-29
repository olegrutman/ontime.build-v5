import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { invoiceOrderReference } from '@/lib/invoiceNumber';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { BillingPeriodPicker, validateBillingPeriod } from './BillingPeriodPicker';
import { type BulkBillableCO, type BulkContract, bulkInvoiceGroups, createBulkCoInvoice, splitBulkInvoiceOrders } from '@/lib/sovInvoiceBuild';

export type { BulkBillableCO, BulkContract };

interface Props {
  projectId: string;
  userId: string;
  cos: BulkBillableCO[];
  contracts: BulkContract[];
  onCancel: () => void;
  onDone: () => void;
}

const money = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n || 0);

export function BulkCOInvoicePanel({ projectId, userId, cos, contracts, onCancel, onDone }: Props) {
  const { billable, partiallyBilled } = useMemo(() => splitBulkInvoiceOrders(cos), [cos]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(billable.map(c => c.co_id)));
  const [combine, setCombine] = useState(true);
  const [periodStart, setPeriodStart] = useState<Date | undefined>();
  const [periodEnd, setPeriodEnd] = useState<Date | undefined>();
  const [periodConfirmed, setPeriodConfirmed] = useState(false);
  const [showWarn, setShowWarn] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const picked = billable.filter(c => selected.has(c.co_id));
  const total = picked.reduce((s, c) => s + c.remaining, 0);
  const groups = useMemo(() => bulkInvoiceGroups(picked, combine), [picked, combine]);
  const invoiceCount = groups.length;
  const dateError = validateBillingPeriod(periodStart, periodEnd, periodConfirmed);
  const allOn = picked.length === billable.length && billable.length > 0;

  const toggle = (id: string) =>
    setSelected(prev => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const submit = async () => {
    if (!picked.length) return;
    if (dateError) {
      setShowWarn(true);
      toast.error(dateError);
      return;
    }
    setSaving(true);
    try {
      for (const group of groups) {
        await createBulkCoInvoice(supabase, {
          projectId, userId, contractId: group.contractId, orders: group.orders, contracts,
          periodStart: format(periodStart!, 'yyyy-MM-dd'), periodEnd: format(periodEnd!, 'yyyy-MM-dd'), notes: notes || null,
        });
      }
      toast.success(invoiceCount === 1 ? 'Invoice created' : `${invoiceCount} invoices created`);
      onDone();
    } catch (e: any) {
      toast.error(e.message || 'Failed to create invoices');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 py-4">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <Label>Select change orders to bill</Label>
          <button
            type="button"
            className="text-xs font-medium text-primary hover:underline"
            onClick={() => setSelected(allOn ? new Set() : new Set(billable.map(c => c.co_id)))}
          >
            {allOn ? 'Clear all' : 'Select all'}
          </button>
        </div>
        <div className="overflow-hidden rounded-lg border border-border bg-muted/30">
          <div className="bg-muted/50 px-3 py-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Approved change orders
            </span>
          </div>
          <div className="max-h-64 divide-y divide-border overflow-y-auto bg-card">
            {billable.length === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground">All approved change orders are fully billed.</div>
            )}
            {billable.map(co => (
              <label key={co.co_id} className="flex cursor-pointer items-center p-3 transition-colors hover:bg-muted/40">
                <Checkbox checked={selected.has(co.co_id)} onCheckedChange={() => toggle(co.co_id)} />
                <div className="ml-3 min-w-0 flex-1">
                  <div className="truncate text-sm text-foreground">
                    {invoiceOrderReference(co.co_number)} · {co.title || 'Change Order'}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {co.to_org_name ? `Bill to ${co.to_org_name}` : 'Upstream party'}
                    {co.already_billed > 0 && ` · ${money(co.already_billed)} already billed`}
                  </div>
                </div>
                <div className="font-mono text-sm font-medium text-foreground">{money(co.remaining)}</div>
              </label>
            ))}
          </div>
        </div>
        {partiallyBilled.length > 0 && (
          <div className="mt-3 rounded-lg border border-state-open/30 bg-state-open-bg p-3 text-state-open-foreground">
            <p className="text-sm font-medium">
              {partiallyBilled.length === 1
                ? '1 partially billed order is not included in this bulk invoice.'
                : `${partiallyBilled.length} partially billed orders are not included in this bulk invoice.`}
            </p>
            <p className="mt-1 text-xs">
              Use New Invoice for progress billing: {partiallyBilled.map(co => invoiceOrderReference(co.co_number)).join(', ')}.
            </p>
          </div>
        )}
      </div>

      <div>
        <Label className="mb-2 block">How should they be invoiced?</Label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { v: true, t: 'One combined invoice', d: 'One invoice number, every item listed under its change order' },
            { v: false, t: 'Separate invoice per CO', d: 'Each change order gets its own itemized invoice' },
          ].map(o => (
            <button
              key={String(o.v)}
              type="button"
              onClick={() => setCombine(o.v)}
              className={cn(
                'rounded-lg border p-3 text-left transition-colors',
                combine === o.v ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/40',
              )}
            >
              <div className="text-sm font-medium text-foreground">{o.t}</div>
              <div className="text-xs text-muted-foreground">{o.d}</div>
            </button>
          ))}
        </div>
        {combine && groups.length > 1 && (
          <p className="mt-2 text-xs text-muted-foreground">
            These change orders bill to {groups.length} different companies, so {groups.length} invoices will be created — one per company.
          </p>
        )}
      </div>

      <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
        <div className="mb-2 flex items-center justify-between">
          <Label className="text-sm">Billing Period</Label>
          {!periodConfirmed && (
            <span className="text-[10px] uppercase tracking-wide text-destructive">Required</span>
          )}
        </div>
        <BillingPeriodPicker
          periodStart={periodStart}
          periodEnd={periodEnd}
          confirmed={periodConfirmed}
          showRequiredWarning={showWarn}
          onChange={(s, e, confirmed) => {
            setPeriodStart(s);
            setPeriodEnd(e);
            setPeriodConfirmed(confirmed && Boolean(s && e));
            if (confirmed) setShowWarn(false);
          }}
        />
      </div>

      <div className="space-y-2">
        <Label>Notes (Optional)</Label>
        <Textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Additional notes..." />
      </div>

      <div className="flex items-center justify-between rounded-lg border border-border bg-primary/5 px-4 py-3">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-primary">Gross Amount</div>
          <div className="font-mono text-2xl font-bold text-foreground">{money(total)}</div>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          {picked.length} {picked.length === 1 ? 'change order' : 'change orders'} selected
        </div>
      </div>

      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={submit} disabled={saving || !picked.length || !!dateError}>
          {saving
            ? 'Creating...'
            : invoiceCount === 1
              ? `Create 1 invoice · ${money(total)}`
              : `Create ${invoiceCount} invoices · ${money(total)}`}
        </Button>
      </div>
    </div>
  );
}
