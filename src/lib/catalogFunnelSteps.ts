import { naturalCompare } from '@/lib/categoryFunnels';
import { NOT_LISTED, NOT_LISTED_LABEL, withNotListedOption } from '@/lib/catalogNotListed';
import { FILTERABLE_FIELDS, FILTER_PRIORITY, SECONDARY_DISPLAY_NAMES } from '@/types/poWizardV2';

/**
 * The catalog's step-by-step filter rules, without any screen: which fields to walk, the choices at a step, and
 * whether a step is asked, applied on its own or passed over. The website's filter and the phone's catalog route
 * both run them.
 */

export interface FunnelValue {
  value: string;
  count: number;
}

/** The fields worth asking about for these products, most telling first: any with at least one value. */
export function filterSequenceFrom(rows: Record<string, unknown>[]): string[] {
  const seen = new Set<string>();
  for (const row of rows) {
    for (const field of FILTERABLE_FIELDS) {
      const value = row[field];
      if (value && typeof value === 'string') seen.add(field);
    }
  }
  return [...FILTERABLE_FIELDS].filter((field) => seen.has(field)).sort((a, b) => (FILTER_PRIORITY[b] || 0) - (FILTER_PRIORITY[a] || 0));
}

/** The values one field takes across the matching products, biggest group first (or in natural size order). */
export function funnelValues(rows: Record<string, unknown>[], field: string, naturalOrder: boolean | undefined): { values: FunnelValue[]; totalProducts: number } {
  const counts: Record<string, number> = {};
  let totalProducts = 0;
  for (const row of rows) {
    totalProducts++;
    const value = row[field];
    if (value) counts[String(value)] = (counts[String(value)] || 0) + 1;
  }
  const values = Object.entries(counts)
    .map(([value, count]) => ({ value, count }))
    .filter((v) => v.count > 0)
    .sort((a, b) => (naturalOrder ? naturalCompare(a.value, b.value) : b.count - a.count));
  return { values, totalProducts };
}

export type FunnelStep =
  /** Nothing to choose, or one value that only some products carry: pass over without filtering. */
  | { kind: 'skip' }
  /** Every remaining product has this one value: apply it without asking. */
  | { kind: 'apply'; value: string }
  | { kind: 'ask'; options: FunnelValue[] };

/** What a step does with the values found for its field. */
export function funnelStep(values: FunnelValue[], totalProducts: number): FunnelStep {
  if (values.length === 0) return { kind: 'skip' };
  const valuedCount = values.reduce((sum, v) => sum + v.count, 0);
  if (values.length === 1 && valuedCount < totalProducts) return { kind: 'skip' };
  if (values.length === 1) return { kind: 'apply', value: values[0]!.value };
  return { kind: 'ask', options: withNotListedOption(values, totalProducts) };
}

/** A choice's wording: lumber types read by their friendly names, blanks as "Other / not listed". */
export function funnelValueLabel(field: string, value: string): string {
  if (value === NOT_LISTED) return NOT_LISTED_LABEL;
  if (field !== 'secondary_category') return value;
  if (value === 'Framing Lumber') return 'Dimensional Lumber & Studs';
  if (value === 'Posts & Timbers') return 'Structural Timbers & Posts';
  return SECONDARY_DISPLAY_NAMES[value] ?? value;
}
