import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Check, Clock, DollarSign, Lock, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { computeCrewHours } from '@/lib/crewWorkload';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { format } from 'date-fns';
import type { COLaborRole, COPricingMode, COLaborEntry } from '@/types/changeOrder';
import { seedFromEntry, seedForNewEntry } from '@/lib/laborEntrySeed';
import { calculateLaborEntryAmount } from '@/lib/laborEntryMath';
import { getNteEntryStatus } from '@/lib/coPricingPresentation';
import { crewPricingEntries } from '@/lib/crewHourReview';
import { PRIVATE_COST_TYPES, privateCostDescription, privateCostTypeFromDescription, type PrivateCostType } from '@/lib/privateCostType';


function fmtHours(n: number) {
  return n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

interface LaborEntryFormProps {
  coId: string;
  lineItemId: string;
  orgId: string;
  enteredByRole: COLaborRole;
  pricingType: 'fixed' | 'tm' | 'nte';
  isTC?: boolean;
  isFC?: boolean;
  isActualCost?: boolean;
  /** When provided, the form edits this existing entry instead of inserting a new one. */
  editingEntry?: COLaborEntry;
  onSaved: () => void;
  onCancel?: () => void;
  /** When provided and editing, shows a "Remove entry" action. */
  onDelete?: () => void | Promise<void>;
  nteCap?: number | null;
  nteUsed?: number;
  /** Effective choice for this item, independent of other items on the order. */
  useCrewPricingBase?: boolean;
}

const QUICK_HOURS = [2, 4, 8, 10];
type EntryMode = 'hourly' | 'lump_sum';

export function LaborEntryForm({
  coId, lineItemId, orgId, enteredByRole, pricingType,
  isTC = false, isFC = false, isActualCost = false,
  editingEntry,
  onSaved, onCancel, onDelete, nteCap, nteUsed = 0,
  useCrewPricingBase = false,
}: LaborEntryFormProps) {
  const { user } = useAuth();
  const isEditing = !!editingEntry;

  const [mode, setMode] = useState<EntryMode>(
    editingEntry
      ? (editingEntry.pricing_mode === 'lump_sum' ? 'lump_sum' : 'hourly')
      : (isActualCost || pricingType === 'fixed' ? 'lump_sum' : 'hourly'),
  );
  const [entryDate, setEntryDate] = useState(editingEntry?.entry_date ?? format(new Date(), 'yyyy-MM-dd'));
  const [hours, setHours] = useState(editingEntry?.hours != null ? String(editingEntry.hours) : '');
  // Seed from the stored BASE rate/amount (pre-markup) so re-saving an edited
  // entry reproduces the same billable figure instead of stacking markup again.
  const entrySeed = editingEntry ? seedFromEntry(editingEntry as any) : null;
  const [rate, setRate] = useState(entrySeed?.rate ?? '');
  const [markup, setMarkup] = useState(entrySeed?.markup ?? '');
  const [lumpSum, setLumpSum] = useState(entrySeed?.lumpSum ?? '');


  // Preserve historical entry notes without asking users to repeat item scope.
  const description = editingEntry?.description ?? '';
  const [completedAt, setCompletedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [internalCost, setInternalCost] = useState('');
  // Private costs carry a category; a custom historical note is preserved as written.
  const savedCostType = isActualCost ? privateCostTypeFromDescription(editingEntry?.description) : null;
  const keepsCustomNote = isActualCost && !!description.trim() && !savedCostType;
  const [costType, setCostType] = useState<PrivateCostType>(savedCostType ?? 'labor_wages');

  // Crew workload math: crew_size × days × hours_per_day = total hours.
  const hasCrewFields = !!(editingEntry?.crew_size ?? editingEntry?.days ?? editingEntry?.hours_per_day);
  // Default new entries to crew math; existing flat-hour entries stay in direct-hours mode.
  const [useCrewMath, setUseCrewMath] = useState(editingEntry ? hasCrewFields : true);
  const [crewSize, setCrewSize] = useState(editingEntry?.crew_size != null ? String(editingEntry.crew_size) : '');
  const [days, setDays] = useState(editingEntry?.days != null ? String(editingEntry.days) : '');
  const [hoursPerDay, setHoursPerDay] = useState(editingEntry?.hours_per_day != null ? String(editingEntry.hours_per_day) : '');

  useEffect(() => {
    let cancelled = false;
    if (pricingType !== 'tm' && pricingType !== 'nte') return;
    void supabase.from('change_orders').select('completed_at').eq('id', coId).maybeSingle().then(({ data }) => {
      if (!cancelled) setCompletedAt(data?.completed_at ?? null);
    });
    return () => { cancelled = true; };
  }, [coId, pricingType]);

  useEffect(() => {
    let cancelled = false;
    async function loadDefaults() {
      // Never override a saved entry's own rate/markup with settings defaults.
      if (isEditing) return;
      if (!user || !orgId) return;
      const [orgRes, rateRes] = await Promise.all([
        supabase.from('org_settings').select('default_hourly_rate, labor_markup_percent').eq('organization_id', orgId).maybeSingle(),
        (supabase.rpc as any)('get_my_hourly_rate'),
      ]);
      if (cancelled) return;
      const seed = seedForNewEntry({
        orgRate: orgRes.data?.default_hourly_rate,
        profileRate: rateRes?.data != null ? Number(rateRes.data) : null,
        orgMarkup: orgRes.data?.labor_markup_percent,
        isTC: isTC && !isActualCost,
      });
      if (seed.rate) setRate(seed.rate);
      if (seed.markup) setMarkup(seed.markup);

    }
    loadDefaults();
    return () => { cancelled = true; };
  }, [user, orgId, isTC, isActualCost, isEditing]);


  // Field-crew logged hours on this line item — importable as internal cost (TC only).
  const [fcHours, setFcHours] = useState(0);
  const [fcCost, setFcCost] = useState(0);
  const [fcEntryIds, setFcEntryIds] = useState<string[]>([]);
  const [importedFC, setImportedFC] = useState(false);
  // Set when the crew's hours were auto-filled into the billable side because
  // this change order is priced off the crew's submitted time.
  const [prefilledFromCrew, setPrefilledFromCrew] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function loadFC() {
      if (!isTC || isActualCost || isEditing || !lineItemId) return;
      const entriesRes = await supabase
        .from('co_labor_entries')
        .select('id, hours, hourly_rate, lump_sum, pricing_mode, crew_review_status')
        .eq('co_line_item_id', lineItemId)
        .eq('entered_by_role', 'FC')
        .eq('is_actual_cost', false);
      const data = entriesRes.data ? crewPricingEntries(entriesRes.data) : null;
      if (cancelled || !data) return;
      let h = 0, c = 0;
      for (const e of data) {
        h += Number(e.hours ?? 0);
        c += e.pricing_mode === 'lump_sum'
          ? Number(e.lump_sum ?? 0)
          : Number(e.hours ?? 0) * Number(e.hourly_rate ?? 0);
      }
      const totalHours = Math.round(h * 100) / 100;
      const totalCost = Math.round(c * 100) / 100;
      setFcHours(totalHours);
      setFcCost(totalCost);
      setFcEntryIds(data.map((e: any) => e.id));

      // Only a crew-priced item pre-fills from the crew's submitted time. A
      // manual item on the same order keeps a fresh, independently editable form.
      if (useCrewPricingBase && totalHours > 0) {
        setMode('hourly');
        setUseCrewMath(false);
        setHours(String(totalHours));
        if (totalCost > 0) {
          setInternalCost(String(totalCost));
          setImportedFC(true);
        }
        setPrefilledFromCrew(true);
      }
    }
    loadFC();
    return () => { cancelled = true; };
  }, [lineItemId, coId, isTC, isActualCost, isEditing, useCrewPricingBase]);

  const crewHoursLocked = isTC && useCrewPricingBase && !isActualCost
    && (fcHours > 0 || !!editingEntry?.crew_pricing_derived);
  const crewSizeValue = parseFloat(crewSize) || 0;
  const daysValue = parseFloat(days) || 0;
  const hoursPerDayValue = parseFloat(hoursPerDay) || 0;
  const crewMathHours = computeCrewHours(crewSizeValue, daysValue, hoursPerDayValue);

  const rawHoursValue = parseFloat(hours) || 0;
  const hoursValue = useCrewMath ? crewMathHours : rawHoursValue;
  const rateValue = parseFloat(rate) || 0;
  const lumpSumValue = parseFloat(lumpSum) || 0;
  const markupPct = parseFloat(markup) || 0;
  const internalCostValue = parseFloat(internalCost) || 0;

  const amounts = calculateLaborEntryAmount({
    mode,
    hours: hoursValue,
    rate: rateValue,
    lumpSum: lumpSumValue,
    isTC,
    isActualCost,
    markupPercent: markupPct,
  });
  const { markupAmount, total: computedTotal } = amounts;

  const replacedEntryAmount = isEditing && !isActualCost ? Number(editingEntry?.line_total ?? 0) : 0;
  const nteStatus = getNteEntryStatus(nteUsed, computedTotal, nteCap, replacedEntryAmount);
  const ntePercent = nteCap && nteCap > 0 ? nteStatus.percentUsed : null;
  const projectedUsed = nteStatus.projectedUsed;
  const willExceed = nteStatus.exceedsCap;

  const fieldValidation =
    !entryDate ? 'Select a date.'
    : mode === 'lump_sum' ? (lumpSumValue <= 0 ? 'Enter an amount greater than zero.' : null)
    : useCrewMath
      ? (crewSizeValue <= 0 ? 'Enter crew size.'
        : daysValue <= 0 ? 'Enter days.'
        : hoursPerDayValue <= 0 ? 'Enter hours per day.'
        : rateValue <= 0 ? 'Enter an hourly rate greater than zero.'
        : null)
    : hoursValue <= 0 ? 'Enter hours greater than zero.'
    : rateValue <= 0 ? 'Enter an hourly rate greater than zero.'
    : null;
  const validationMessage = fieldValidation ?? (!isActualCost && willExceed
    ? `This entry exceeds the remaining NTE allowance of $${nteStatus.remainingBeforeEntry.toFixed(2)}.`
    : null);

  const canSave = !validationMessage;

  function handleQuickHour(h: number) {
    setHours(String(h));
    setMode('hourly');
    setUseCrewMath(false);
  }

  function resetForm() {
    setHours(''); setLumpSum('');
    setInternalCost('');
    setImportedFC(false);
    setEntryDate(format(new Date(), 'yyyy-MM-dd'));
    setCrewSize(''); setDays(''); setHoursPerDay(''); setUseCrewMath(true);
  }

  function getDbMode(): COPricingMode { return mode === 'lump_sum' ? 'lump_sum' : 'hourly'; }
  function getDbHours() { return mode === 'hourly' ? hoursValue : null; }
  function getCrewFields() {
    if (mode !== 'hourly' || !useCrewMath) return { crew_size: null, days: null, hours_per_day: null };
    return {
      crew_size: crewSizeValue > 0 ? crewSizeValue : null,
      days: daysValue > 0 ? daysValue : null,
      hours_per_day: hoursPerDayValue > 0 ? hoursPerDayValue : null,
    };
  }

  // Base = actual cost or pre-markup charge; only billable TC entries carry markup.
  const effectiveMarkup = amounts.effectiveMarkup;
  function baseHourly() { return mode === 'hourly' ? rateValue : null; }
  function billableHourly() { return amounts.effectiveRate; }
  function baseLump() { return mode === 'lump_sum' ? lumpSumValue : null; }
  function billableLump() { return amounts.effectiveLumpSum; }

  const savedDescription = isActualCost && !keepsCustomNote
    ? privateCostDescription(costType)
    : (description.trim() || null);

  async function attemptSave() {
    if (!user) { toast.error('Sign in required'); return; }
    if (!canSave) { toast.error(validationMessage ?? 'Complete required fields.'); return; }

    if (!isActualCost && willExceed) {
      toast.error(`This entry exceeds the NTE ceiling. Reduce it to ${money(nteStatus.remainingBeforeEntry)} or less, or request an increase.`);
      return;
    }

    setSaving(true);
    try {
      const crewFields = getCrewFields();

      if (isEditing && editingEntry) {
        const { error } = await supabase
          .from('co_labor_entries')
          .update({
            crew_pricing_derived: isTC && useCrewPricingBase && !isActualCost,
            entry_date: entryDate,
            pricing_mode: getDbMode(),
            hours: getDbHours(),
            base_hourly_rate: baseHourly(),
            base_lump_sum: baseLump(),
            markup_percent: effectiveMarkup,
            hourly_rate: billableHourly(),
            lump_sum: billableLump(),
            description: savedDescription,
            crew_size: crewFields.crew_size,
            days: crewFields.days,
            hours_per_day: crewFields.hours_per_day,
          })
          .eq('id', editingEntry.id);
        if (error) throw error;
        toast.success('Entry updated');
        onSaved();
        return;
      }

      const { error } = await supabase.from('co_labor_entries').insert({
        co_id: coId, co_line_item_id: lineItemId, org_id: orgId,
        entered_by_role: enteredByRole, entry_date: entryDate,
        pricing_mode: getDbMode(),
        hours: getDbHours(),
        base_hourly_rate: baseHourly(),
        base_lump_sum: baseLump(),
        markup_percent: effectiveMarkup,
        hourly_rate: billableHourly(),
        lump_sum: billableLump(),
        description: savedDescription, is_actual_cost: isActualCost,
        crew_pricing_derived: isTC && prefilledFromCrew && hoursValue === fcHours && !isActualCost,
        crew_size: crewFields.crew_size,
        days: crewFields.days,
        hours_per_day: crewFields.hours_per_day,
      });
      if (error) throw error;

      // Only the crew's own charge on a crew-priced item is mirrored automatically;
      // every other private cost is added from the separate Private costs area.
      if (!isActualCost && prefilledFromCrew && importedFC && internalCostValue > 0) {
        await supabase.from('co_labor_entries').insert({
          co_id: coId, co_line_item_id: lineItemId, org_id: orgId,
          entered_by_role: enteredByRole, entry_date: entryDate,
          pricing_mode: 'lump_sum',
          base_lump_sum: internalCostValue,
          markup_percent: 0,
          lump_sum: internalCostValue,
          description: privateCostDescription('labor_wages'),
          is_actual_cost: true,
          crew_pricing_derived: isTC && prefilledFromCrew && importedFC && internalCostValue === fcCost,
          // Provenance: ties this internal cost row back to the crew time it came from.
          source_fc_entry_ids: importedFC && fcEntryIds.length > 0 ? fcEntryIds : null,
        });
      }

      // NTE threshold notifications
      if (nteCap && nteCap > 0 && !isActualCost) {
        const newUsed = nteUsed + computedTotal;
        const pct = (newUsed / nteCap) * 100;
        const prevPct = (nteUsed / nteCap) * 100;
        if ((pct >= 100 && prevPct < 100) || (pct >= 80 && prevPct < 80)) {
          try {
            const { sendCONotification, buildCONotification } = await import('@/lib/coNotifications');
            const { data: coData } = await supabase.from('change_orders').select('title, project_id, org_id, assigned_to_org_id').eq('id', coId).single();
            if (coData) {
              const notifType = pct >= 100 ? 'NTE_BLOCKED_100' : 'NTE_WARNING_80';
              const orgs = [coData.org_id, coData.assigned_to_org_id].filter(Boolean) as string[];
              const { title, body } = buildCONotification(notifType, coData.title);
              for (const oid of orgs) {
                const { data: members } = await supabase.from('user_org_roles').select('user_id').eq('organization_id', oid).limit(10);
                if (members) {
                  // Exclude the actor from receiving their own NTE notification
                  for (const m of members) { if (m.user_id !== user.id) { sendCONotification({ recipient_user_id: m.user_id, recipient_org_id: oid, co_id: coId, project_id: coData.project_id, type: notifType, title, body }); } }
                }
              }
            }
          } catch { /* non-critical */ }
        }
      }

      toast.success('Entry saved');
      resetForm();
      onSaved();
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to save');
    } finally { setSaving(false); }
  }

  const fieldInput = 'w-full h-10 rounded-lg px-3 text-sm bg-background border border-border text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:border-[hsl(var(--amber))] focus:ring-2 focus:ring-[hsl(var(--amber)/0.25)] transition-colors';
  const microLabel = 'text-[10px] uppercase tracking-wider font-bold text-muted-foreground';
  const mono = { fontFamily: "'IBM Plex Mono', monospace" };
  const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

  return (
    <div className="w-full min-w-0 rounded-2xl overflow-hidden border border-border bg-card shadow-md">
      {/* Header / mode switch */}
      <div className="px-4 py-3 border-b border-border bg-muted/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {isActualCost ? <Lock className="h-3.5 w-3.5 text-muted-foreground" /> : <DollarSign className="h-3.5 w-3.5" style={{ color: 'hsl(var(--amber-d))' }} />}
          <h3 className="text-xs uppercase tracking-widest font-bold text-muted-foreground truncate font-heading">
            {isEditing
              ? (isActualCost ? 'Edit private cost' : 'Edit pricing entry')
              : (isActualCost ? 'Add private cost' : pricingType === 'fixed' ? 'Add pricing entry' : 'Log dated actuals')}
          </h3>
        </div>
        <div className="grid grid-cols-2 w-full sm:w-auto p-1 rounded-lg bg-background border border-border">
          {([
            { key: 'hourly' as const, label: isActualCost ? 'Hours × rate' : 'Hours', icon: Clock },
            { key: 'lump_sum' as const, label: isActualCost ? 'Amount' : 'Flat rate', icon: DollarSign },
          ]).map(opt => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setMode(opt.key)}
              disabled={crewHoursLocked && opt.key === 'lump_sum'}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded transition-all flex items-center justify-center gap-1.5 whitespace-nowrap',
                mode === opt.key ? 'shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
              style={mode === opt.key ? { background: 'hsl(var(--amber))', color: 'hsl(var(--navy))' } : undefined}
            >
              <opt.icon className="h-3 w-3" />
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {isActualCost && (
          <section className="space-y-2" aria-label="Cost type">
            <h4 className="text-sm font-semibold text-foreground">What kind of cost is this?</h4>
            {keepsCustomNote ? (
              <p className="break-words text-sm text-muted-foreground">Saved note: {description.trim()}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {PRIVATE_COST_TYPES.map(t => (
                  <Button key={t.key} type="button" size="sm" variant={costType === t.key ? 'default' : 'outline'} aria-pressed={costType === t.key} onClick={() => setCostType(t.key)}>
                    {t.label}
                  </Button>
                ))}
              </div>
            )}
            <p className="text-sm leading-relaxed text-muted-foreground">Private costs are never billed and never shown to the other company. They only feed your margin.</p>
          </section>
        )}
        {mode === 'hourly' && (crewHoursLocked ? (
          <section className="rounded-xl border border-border bg-muted/30 p-3" aria-label="Approved crew hours">
            <h4 className="text-sm font-semibold text-foreground">Approved Crew hours: {fmtHours(hoursValue)}</h4>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Hours stay tied to this item’s approved Crew time. You can adjust your billable rate and markup.</p>
          </section>
        ) : (
          <section className="space-y-2" aria-label="Time entry method">
            <h4 className="text-sm font-semibold text-foreground">How are you entering time?</h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button type="button" variant={useCrewMath ? 'outline' : 'default'} aria-pressed={!useCrewMath} onClick={() => setUseCrewMath(false)} className="h-auto min-h-10 whitespace-normal px-3 py-2">
                Total hours
              </Button>
              <Button type="button" variant={useCrewMath ? 'default' : 'outline'} aria-pressed={useCrewMath} onClick={() => setUseCrewMath(true)} className="h-auto min-h-10 whitespace-normal px-3 py-2">
                Crew × days × hours
              </Button>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {useCrewMath
                ? 'Enter the number of workers, days worked, and hours per worker each day. For example: 3 workers × 2 days × 8 hours = 48 total hours.'
                : 'Enter the combined hours worked by everyone. For example: 3 workers working 8 hours each = 24 total hours.'}
            </p>
          </section>
        ))}

        {/* Billable precision grid — stable 4/4/4 geometry */}
        <div className="grid grid-cols-12 gap-3">
          {mode === 'hourly' ? (
            <>
              {useCrewMath ? (
                <>
                  <div className="col-span-4 space-y-1.5">
                    <label className={microLabel} style={{ color: 'hsl(var(--amber-d))' }}>Workers</label>
                    <div className="relative">
                      <input
                        type="number" step="1" min="0" value={crewSize} onChange={e => setCrewSize(e.target.value)} placeholder="0"
                        className={cn(fieldInput, 'text-center text-base font-semibold')}
                        style={{ ...mono, color: 'hsl(var(--amber-d))' }}
                      />
                    </div>
                  </div>
                  <div className="col-span-4 space-y-1.5">
                    <label className={microLabel} style={{ color: 'hsl(var(--amber-d))' }}>Days</label>
                    <div className="relative">
                      <input
                        type="number" step="0.5" min="0" value={days} onChange={e => setDays(e.target.value)} placeholder="0"
                        className={cn(fieldInput, 'text-center text-base font-semibold')}
                        style={{ ...mono, color: 'hsl(var(--amber-d))' }}
                      />
                    </div>
                  </div>
                  <div className="col-span-4 space-y-1.5">
                    <label className={microLabel} style={{ color: 'hsl(var(--amber-d))' }}>Hours/day</label>
                    <div className="relative">
                      <input
                        type="number" step="0.25" min="0" value={hoursPerDay} onChange={e => setHoursPerDay(e.target.value)} placeholder="0"
                        className={cn(fieldInput, 'text-center text-base font-semibold')}
                        style={{ ...mono, color: 'hsl(var(--amber-d))' }}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="col-span-6 sm:col-span-4 space-y-1.5">
                  <label className={microLabel} style={{ color: 'hsl(var(--amber-d))' }}>Hours</label>
                  <div className="relative">
                    <input
                      type="number" step="0.25" min="0" value={hours} onChange={e => setHours(e.target.value)} placeholder="0"
                      disabled={crewHoursLocked}
                      aria-label={crewHoursLocked ? 'Approved crew hours' : 'Hours'}
                      className={cn(fieldInput, 'text-right text-base font-semibold pr-12', crewHoursLocked && 'bg-muted/50 text-muted-foreground')}
                      style={{ ...mono, color: 'hsl(var(--amber-d))' }}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold uppercase text-muted-foreground pointer-events-none">hrs</span>
                  </div>
                </div>
              )}
              <div className={useCrewMath ? 'col-span-12 sm:col-span-4 space-y-1.5' : 'col-span-6 sm:col-span-4 space-y-1.5'}>
                <label className={microLabel}>Rate</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                  <input
                    type="number" step="0.01" min="0" value={rate} onChange={e => setRate(e.target.value)}
                    className={cn(fieldInput, 'text-right text-base font-semibold pl-7 pr-10')}
                    style={mono}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold uppercase text-muted-foreground pointer-events-none">/hr</span>
                </div>
              </div>
            </>
          ) : (
            <div className="col-span-12 sm:col-span-8 space-y-1.5">
              <label className={microLabel} style={{ color: 'hsl(var(--amber-d))' }}>{isActualCost ? 'Cost amount' : 'Billable amount'}</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                <input
                  type="number" step="0.01" min="0" value={lumpSum} onChange={e => setLumpSum(e.target.value)} placeholder="0.00"
                  className={cn(fieldInput, 'text-right text-base font-semibold pl-7')}
                  style={{ ...mono, color: 'hsl(var(--amber-d))' }}
                />
              </div>
            </div>
          )}

          {/* Third precision cell always occupied: markup (TC) or line total (others) */}
          {isTC && !isActualCost ? (
            <div className="col-span-12 sm:col-span-4 space-y-1.5">
              <label className={microLabel}>Markup</label>
              <div className="relative">
                <input
                  type="number" step="0.5" min="0" value={markup} onChange={e => setMarkup(e.target.value)} placeholder="0"
                  className={cn(fieldInput, 'text-right text-base font-semibold pr-8')}
                  style={mono}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground pointer-events-none">%</span>
              </div>
            </div>
          ) : (
            <div className="col-span-12 sm:col-span-4 space-y-1.5">
              <label className={microLabel}>Pricing basis</label>
              <div className={cn(fieldInput, 'flex items-center justify-end bg-muted/50 text-xs font-semibold text-muted-foreground')}>
                {isActualCost ? 'Actual base cost' : 'No markup'}
              </div>
            </div>
          )}
        </div>

        {/* Crew math toggle + workload summary */}
        {mode === 'hourly' && (
          <div className="space-y-2">
            {useCrewMath ? (
              <div className="rounded-xl border border-border bg-muted/30 p-3 flex items-center justify-between">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">Workload</span>
                  <span className="text-sm font-semibold text-foreground">
                    {crewSizeValue || 0} workers × {daysValue || 0} days × {hoursPerDayValue || 0} hr/day
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground block">Total hours</span>
                  <span className="text-lg font-bold" style={{ ...mono, color: 'hsl(var(--amber-d))' }}>
                    {fmtHours(hoursValue)}
                  </span>
                </div>
              </div>
            ) : !isActualCost && !crewHoursLocked && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground shrink-0">Quick</span>
                <div className="flex gap-2 flex-1">
                  {QUICK_HOURS.map(h => (
                    <button
                      key={h} type="button" onClick={() => handleQuickHour(h)}
                      className={cn(
                        'flex-1 h-8 rounded-lg text-xs font-bold border transition-colors',
                        hoursValue === h
                          ? 'border-transparent'
                          : 'border-border bg-background text-muted-foreground hover:text-foreground hover:border-[hsl(var(--amber)/0.5)]',
                      )}
                      style={hoursValue === h ? { background: 'hsl(var(--amber))', color: 'hsl(var(--navy))' } : undefined}
                    >
                      {h}h
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-start gap-4 border-t border-border pt-4">
          {!isActualCost && (pricingType === 'tm' || pricingType === 'nte') && (
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label className="text-xs text-muted-foreground">Work completed (%) · order</Label>
              <p className="font-mono text-lg font-semibold text-foreground">{completedAt ? '100%' : 'Not recorded'}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">Progress is separate from hours and charges.</p>
            </div>
          )}
          <div className="w-40 max-w-full space-y-1.5 sm:w-44 sm:shrink-0">
            <Label htmlFor={`labor-date-${lineItemId}`} className="text-xs text-muted-foreground">{isActualCost ? 'Cost date' : 'Work date'}</Label>
            <Input id={`labor-date-${lineItemId}`} type="date" value={entryDate} onChange={e => setEntryDate(e.target.value)} aria-label={isActualCost ? 'Cost date' : 'Work date'} className="h-9 text-sm" />
          </div>
        </div>

        {/* Crew-time prefill note */}
        {prefilledFromCrew && !isActualCost && (
          <div className="rounded-lg px-3 py-2 text-[11px] font-medium" style={{ background: 'hsl(var(--amber)/0.12)', color: 'hsl(var(--amber-d))' }}>
            Filled in from the crew's submitted time: {fmtHours(fcHours)} hrs at your rate. Change anything before you save.
          </div>
        )}

        {/* Live math expression */}

        <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-1.5" style={mono}>
          {mode === 'hourly' ? (
            <>
              <span>{hoursValue || 0} hrs</span>
              <span className="text-muted-foreground/60">×</span>
              <span>{money(rateValue)}</span>
            </>
          ) : (
            <span>{money(lumpSumValue)}</span>
          )}
          {markupAmount > 0 && (
            <>
              <span className="text-muted-foreground/60">+</span>
              <span>{markupPct}% markup ({money(markupAmount)})</span>
            </>
          )}
          <span className="text-muted-foreground/60">→</span>
          <span className="font-semibold text-foreground">Total below</span>
        </div>

        {!isActualCost && !isEditing && (isTC || isFC) && (
          <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {prefilledFromCrew && importedFC
                ? `This entry is billable only. The crew's ${money(internalCostValue)} charge is kept as your private cost for this item.`
                : 'This entry is billable only. Add wages and other private costs separately under Private costs.'}
            </span>
          </p>
        )}

        {/* The NTE ceiling is a hard stop, not a warning that can be bypassed. */}
        {!isActualCost && pricingType === 'nte' && nteCap != null && nteCap > 0 && (
          <div className={cn(
            'rounded-xl border p-3.5',
            willExceed ? 'border-destructive/50 bg-destructive/5' : nteStatus.approachingCap ? 'border-state-open/40 bg-state-open-bg' : 'border-border bg-muted/30',
          )}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className={cn('text-[11px] font-bold uppercase tracking-tight', willExceed ? 'text-destructive' : 'text-foreground')}>
                {willExceed ? 'Ceiling exceeded' : 'NTE allowance'}
              </p>
              <p className="font-mono text-xs font-semibold text-foreground">{money(nteStatus.remainingBeforeEntry)} remaining before this entry</p>
            </div>
            <p className={cn('mt-1 text-xs leading-relaxed', willExceed ? 'text-destructive' : 'text-muted-foreground')}>
              Projected: {money(projectedUsed)} of {money(nteCap)} ({ntePercent?.toFixed(1)}%).
              {willExceed ? ' Reduce this entry or request an approved cap increase.' : nteStatus.approachingCap ? ' This entry uses at least 80% of the ceiling.' : ''}
            </p>
          </div>
        )}
      </div>

      {/* Summary + actions */}
      <div className="px-4 py-3 border-t border-border bg-muted/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-5">
            <div className="flex flex-col">
              <span className="text-[9px] uppercase tracking-widest font-bold text-muted-foreground">
                {isActualCost ? 'Cost total' : 'Billable total'}
              </span>
              <span className="text-lg font-bold text-foreground" style={mono}>{money(computedTotal)}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isEditing && onDelete && (
              <button
                type="button"
                onClick={() => onDelete()}
                disabled={saving}
                className="px-3 py-2 text-sm font-bold text-destructive/80 hover:text-destructive transition-colors inline-flex items-center gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove entry
              </button>
            )}
            {onCancel && (
              <button type="button" onClick={onCancel} className="px-4 py-2 text-sm font-bold text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
            )}
            <Button
              onClick={attemptSave}
              disabled={!canSave || saving}
              className="h-10 px-6 text-sm font-bold gap-2 rounded-lg shadow-sm"
              style={{ background: 'hsl(var(--amber))', color: 'hsl(var(--navy))' }}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {isActualCost ? (isEditing ? 'Update cost' : 'Save cost') : isEditing ? 'Update entry' : 'Save entry'}
            </Button>
          </div>
        </div>
    </div>
  );
}
