import { format, parseISO } from 'date-fns';

import { toCents } from '@/lib/money';
import { money, type ProjectLedger } from '@/lib/kpiLedger';

/** Crew Tracker category that has always meant rented equipment. */
export const CREW_EQUIPMENT_CATEGORY = 'Equipment rental';

export interface EquipmentCostLike {
  total_amount: number;
  cost_category?: string | null | undefined;
  tracker_category?: string | null | undefined;
  entry_date?: string | null | undefined;
  rental_start?: string | null | undefined;
  rental_end?: string | null | undefined;
}

/** One rule for every screen: logged as equipment, or a crew's equipment rental expense. */
export function isEquipmentCost(e: Pick<EquipmentCostLike, 'cost_category' | 'tracker_category'>) {
  return e.cost_category === 'equipment' || e.tracker_category === CREW_EQUIPMENT_CATEGORY;
}

/** On rent = it has gone out and has not come back yet. Dates are plain YYYY-MM-DD strings. */
export function isOnRent(e: Pick<EquipmentCostLike, 'rental_start' | 'rental_end'>, today: string) {
  if (!e.rental_start || e.rental_start > today) return false;
  return !e.rental_end || e.rental_end >= today;
}

export function equipmentSummary<T extends EquipmentCostLike>(entries: T[], today: string) {
  const rows = entries.filter(isEquipmentCost);
  const total = toCents(rows.reduce((sum, e) => sum + Number(e.total_amount || 0), 0));
  const latest = rows.reduce<T | null>((best, e) => (!best || (e.entry_date ?? '') > (best.entry_date ?? '') ? e : best), null);
  return { total, count: rows.length, onRent: rows.filter(e => isOnRent(e, today)).length, latest };
}

export interface EquipmentFormValues {
  vendor: string;
  description: string;
  amount: number;
  entryDate: string;
  rentalStart: string;
  rentalEnd: string;
}

/** Returns the first problem with the form in plain words, or null when it can be saved. */
export function equipmentFormError(v: EquipmentFormValues): string | null {
  if (!v.vendor.trim()) return 'Enter the rental company.';
  if (!v.description.trim()) return 'Enter what the equipment is.';
  if (!Number.isFinite(v.amount) || v.amount <= 0) return 'Enter an amount greater than zero.';
  if (!v.entryDate) return 'Enter the invoice date.';
  if (v.rentalEnd && !v.rentalStart) return 'Enter the on-rent date before the off-rent date.';
  if (v.rentalStart && v.rentalEnd && v.rentalEnd < v.rentalStart) return 'The off-rent date cannot be before the on-rent date.';
  return null;
}

/**
 * Adds logged equipment spending to a General Contractor's or Subcontractor's
 * ledger, once. Crew companies must NOT use this: their equipment entries are
 * already inside Crew Tracker spending (withCrewSpending).
 */
export function withEquipmentSpending(ledger: ProjectLedger, actual: number): ProjectLedger {
  const spend = toCents(actual);
  if (spend <= 0) return ledger;
  const revisedCost = toCents(ledger.revisedCost.value + spend);
  const earnedCost = toCents(ledger.earnedCost.value + spend);
  const forecastMargin = toCents(ledger.revisedContract.value - revisedCost);
  const marginToDate = toCents(ledger.billed.value - earnedCost);
  const forecastKnown = ledger.revisedContract.known;
  const earnedKnown = ledger.billed.value > 0;
  return {
    ...ledger,
    revisedCost: { ...ledger.revisedCost, value: revisedCost, known: true, formula: `${ledger.revisedCost.formula} + ${money(spend)} equipment logged` },
    forecastMargin: {
      ...ledger.forecastMargin, value: forecastMargin, known: forecastKnown,
      formula: `${money(ledger.revisedContract.value)} revenue − ${money(revisedCost)} cost, including equipment logged`,
    },
    forecastMarginPct: forecastKnown && ledger.revisedContract.value > 0 ? (forecastMargin / ledger.revisedContract.value) * 100 : 0,
    earnedCost: { ...ledger.earnedCost, value: earnedCost, known: true, formula: `${ledger.earnedCost.formula} + equipment logged` },
    marginToDate: {
      ...ledger.marginToDate, value: marginToDate, known: earnedKnown,
      formula: `${money(ledger.billed.value)} billed − ${money(earnedCost)} cost incurred, including equipment logged`,
    },
    marginToDatePct: ledger.billed.value > 0 ? (marginToDate / ledger.billed.value) * 100 : 0,
    marginToDateMeaningful: earnedKnown,
  };
}

/** "Jun 18, 2026" for a saved day; empty when there is none. */
export const equipmentDay = (day: string | null | undefined) => (day ? format(parseISO(day), 'MMM d, yyyy') : '');

/** "On rent Jun 1, 2026 – Jun 18, 2026" or "On rent since Jun 1, 2026"; empty when no rental dates were entered. */
export function equipmentRentalPeriod(entry: Pick<EquipmentCostLike, 'rental_start' | 'rental_end'>): string {
  if (!entry.rental_start) return '';
  return entry.rental_end ? `On rent ${equipmentDay(entry.rental_start)} – ${equipmentDay(entry.rental_end)}` : `On rent since ${equipmentDay(entry.rental_start)}`;
}

/** "Sunbelt Rentals · Invoice 4411 · Jun 18, 2026". */
export function equipmentEntryDetails(entry: { equipment_vendor?: string | null | undefined; equipment_invoice_number?: string | null | undefined; entry_date?: string | null | undefined }): string {
  return [entry.equipment_vendor, entry.equipment_invoice_number && `Invoice ${entry.equipment_invoice_number}`, equipmentDay(entry.entry_date)].filter(Boolean).join(' · ');
}

/** The line under the Equipment cost figure. */
export function equipmentCardSub(summary: { count: number; latest: { entry_date?: string | null | undefined } | null }, state: { isError?: boolean; isLoading?: boolean } = {}): string {
  if (state.isError) return 'Equipment costs could not be loaded';
  if (state.isLoading) return 'Loading equipment costs…';
  if (summary.count === 0) return 'No equipment costs logged yet. Open to add a rental invoice.';
  return `${summary.count} invoice${summary.count === 1 ? '' : 's'} logged${summary.latest?.entry_date ? ` · latest ${equipmentDay(summary.latest.entry_date)}` : ''}`;
}

/** What the card tells the company about who sees these costs and how they count. */
export function equipmentPrivacyNote(isCrew: boolean): { main: string; avoid: string } {
  return {
    main: `Only your company sees these costs. Each one counts once in your project cost and margin${isCrew ? ', and it also appears in your Crew Tracker spending.' : '.'}`,
    avoid: 'Leave out equipment already priced on a change order or work order, so it is not counted twice.',
  };
}
