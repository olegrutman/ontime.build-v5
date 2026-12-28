import { useState, type FormEvent } from 'react';
import { format, parseISO } from 'date-fns';
import { FileText, Plus, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { C, fontMono, KpiCard, type PillType } from '@/components/shared/KpiCard';
import { money } from '@/lib/kpiLedger';
import { parseMoney } from '@/lib/money';
import { equipmentFormError, equipmentSummary, isOnRent } from '@/lib/equipmentCost';
import { equipmentDocument, type EquipmentCost, type useEquipmentCosts } from '@/hooks/useEquipmentCosts';
import { EquipmentInvoiceUploadPanel } from '@/components/project/EquipmentInvoiceUploadPanel';

const exact = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const day = (d: string | null | undefined) => (d ? format(parseISO(d), 'MMM d, yyyy') : '');
const todayIso = () => format(new Date(), 'yyyy-MM-dd');

function rentalPeriod(e: EquipmentCost) {
  if (!e.rental_start) return '';
  return e.rental_end ? `On rent ${day(e.rental_start)} – ${day(e.rental_end)}` : `On rent since ${day(e.rental_start)}`;
}

const blank = () => ({ vendor: '', description: '', invoiceNumber: '', entryDate: todayIso(), rentalStart: '', rentalEnd: '', amount: '' });

/**
 * Equipment KPI card for the project overview. The total is what this company
 * logged for rented equipment on this project; the pop-up lists every invoice
 * and is where a new one is added. Nothing here is visible to another company.
 */
export function EquipmentCostCard({ equipment, idx = 6 }: { equipment: ReturnType<typeof useEquipmentCosts>; idx?: number | undefined }) {
  const today = todayIso();
  const summary = equipmentSummary(equipment.entries, today);
  const [adding, setAdding] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [form, setForm] = useState(blank);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const set = (key: keyof ReturnType<typeof blank>) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const amount = parseMoney(form.amount);
    const error = equipmentFormError({ ...form, amount });
    setProblem(error);
    if (error) return;
    try {
      await equipment.add.mutateAsync({ ...form, amount, file });
      setForm(blank()); setFile(null); setAdding(false);
    } catch { /* the save reports its own error */ }
  };

  const pills: { type: PillType; text: string }[] = [
    ...(summary.onRent > 0 ? [{ type: 'pw' as const, text: `${summary.onRent} on rent` }] : []),
    { type: 'pm', text: 'Private' },
  ];
  const sub = equipment.isError ? 'Equipment costs could not be loaded'
    : equipment.isLoading ? 'Loading equipment costs…'
    : summary.count === 0 ? 'No equipment costs logged yet. Open to add a rental invoice.'
    : `${summary.count} invoice${summary.count === 1 ? '' : 's'} logged${summary.latest?.entry_date ? ` · latest ${day(summary.latest.entry_date)}` : ''}`;

  return (
    <KpiCard label="EQUIPMENT COST" value={equipment.isLoading ? '…' : money(summary.total)} sub={sub}
      accent={C.yellow} icon="🏗️" iconBg={C.yellowBg} idx={idx} pills={pills}>
      <div className="space-y-4 p-4 sm:p-6">
        <div className="rounded-lg border border-border bg-accent p-3 text-xs text-muted-foreground [overflow-wrap:anywhere]">
          Only your company sees these costs. Each one counts once in your project cost and margin
          {equipment.isCrew ? ', and it also appears in your Crew Tracker spending.' : '.'}
          <div className="mt-1">Leave out equipment already priced on a change order or work order, so it is not counted twice.</div>
        </div>

        {uploadOpen && equipment.orgId ? (
          <div className="rounded-xl border border-border p-3 sm:p-4">
            <EquipmentInvoiceUploadPanel orgId={equipment.orgId} orgType={equipment.orgType} fixedProjectId={equipment.projectId}
              onCancel={() => setUploadOpen(false)} onSaved={() => setUploadOpen(false)} />
          </div>
        ) : adding ? (
          <form onSubmit={submit} className="space-y-3 rounded-xl border border-border p-3 sm:p-4" noValidate>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label htmlFor="eq-vendor">Rental company</Label>
                <Input id="eq-vendor" value={form.vendor} onChange={set('vendor')} placeholder="e.g. Sunbelt Rentals" /></div>
              <div className="space-y-1"><Label htmlFor="eq-desc">Equipment</Label>
                <Input id="eq-desc" value={form.description} onChange={set('description')} placeholder="e.g. 32 ft scissor lift" /></div>
              <div className="space-y-1"><Label htmlFor="eq-amount">Invoice total</Label>
                <Input id="eq-amount" inputMode="decimal" value={form.amount} onChange={set('amount')} placeholder="0.00" />
                <p className="text-xs text-muted-foreground">Include delivery, fuel and tax.</p></div>
              <div className="space-y-1"><Label htmlFor="eq-number">Invoice number (optional)</Label>
                <Input id="eq-number" value={form.invoiceNumber} onChange={set('invoiceNumber')} /></div>
              <div className="space-y-1"><Label htmlFor="eq-date">Invoice date</Label>
                <Input id="eq-date" type="date" value={form.entryDate} onChange={set('entryDate')} /></div>
              <div className="space-y-1"><Label htmlFor="eq-file">Invoice file (optional)</Label>
                <Input id="eq-file" type="file" accept="application/pdf,image/*" onChange={e => setFile(e.target.files?.[0] ?? null)} />
                <p className="text-xs text-muted-foreground">PDF or photo, up to 20 MB.</p></div>
              <div className="space-y-1"><Label htmlFor="eq-start">On rent from (optional)</Label>
                <Input id="eq-start" type="date" value={form.rentalStart} onChange={set('rentalStart')} /></div>
              <div className="space-y-1"><Label htmlFor="eq-end">Off rent (optional)</Label>
                <Input id="eq-end" type="date" value={form.rentalEnd} onChange={set('rentalEnd')} />
                <p className="text-xs text-muted-foreground">Leave empty while it is still on site.</p></div>
            </div>
            {problem && <p role="alert" className="text-sm font-medium text-destructive">{problem}</p>}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="submit" disabled={equipment.add.isPending}>{equipment.add.isPending ? 'Saving…' : 'Save equipment cost'}</Button>
              <Button type="button" variant="ghost" onClick={() => { setAdding(false); setProblem(null); }}>Cancel</Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="w-full sm:w-auto" disabled={!equipment.orgId} onClick={() => setUploadOpen(true)}>
              <Upload className="mr-1 h-4 w-4" /> Upload invoice PDF
            </Button>
            <Button variant="outline" className="w-full sm:w-auto" disabled={!equipment.orgId} onClick={() => setAdding(true)}>
              <Plus className="mr-1 h-4 w-4" /> Add manually
            </Button>
          </div>
        )}

        {equipment.isError && <p className="text-sm text-destructive">Equipment costs could not be loaded. Reload the page to try again.</p>}
        {!equipment.isLoading && !equipment.isError && summary.count === 0 && !adding && !uploadOpen && (
          <p className="py-4 text-center text-sm text-muted-foreground">No equipment costs logged on this project yet.</p>
        )}

        {summary.count > 0 && (
          <div>
            <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
              <span className="text-[0.7rem] font-semibold uppercase text-muted-foreground">Invoices</span>
              <span className="text-sm font-bold text-foreground" style={fontMono}>{exact(summary.total)}</span>
            </div>
            <ul className="divide-y divide-border">
              {equipment.entries.map(e => {
                const details = [e.equipment_vendor, e.equipment_invoice_number && `Invoice ${e.equipment_invoice_number}`, day(e.entry_date)].filter(Boolean).join(' · ');
                return (
                  <li key={e.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-3">
                    <div className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
                      <p className="text-sm font-semibold text-foreground">{e.description || 'Equipment'}</p>
                      <p className="text-xs text-muted-foreground">{details}</p>
                      {e.rental_start && (
                        <p className="text-xs text-muted-foreground">
                          {rentalPeriod(e)}{isOnRent(e, today) && <span className="ml-1 font-semibold text-foreground">· on rent now</span>}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1">
                      <span className="mr-1 text-sm font-bold text-foreground" style={fontMono}>{exact(Number(e.total_amount))}</span>
                      {confirmId === e.id ? (
                        <>
                          <Button size="sm" variant="destructive" disabled={equipment.remove.isPending}
                            onClick={() => equipment.remove.mutate(e, { onSettled: () => setConfirmId(null) })}>Remove</Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)}>Keep</Button>
                        </>
                      ) : (
                        <>
                          {equipmentDocument(e) && (
                            <Button size="sm" variant="ghost" onClick={() => { void equipment.openDocument(e); }}>
                              <FileText className="mr-1 h-4 w-4" /> View invoice
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" aria-label={`Remove ${e.description || 'equipment cost'}`} onClick={() => setConfirmId(e.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </KpiCard>
  );
}
