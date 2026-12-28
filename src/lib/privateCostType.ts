/** Categories for a company's private (never shared) cost on an order item. */
export type PrivateCostType = 'labor_wages' | 'subcontractor' | 'materials' | 'equipment' | 'other';

export const PRIVATE_COST_TYPES: { key: PrivateCostType; label: string }[] = [
  { key: 'labor_wages', label: 'Wages' },
  { key: 'subcontractor', label: 'Subcontractor' },
  { key: 'materials', label: 'Materials' },
  { key: 'equipment', label: 'Equipment' },
  { key: 'other', label: 'Other' },
];

/** The saved note for a private cost is its category label. */
export function privateCostDescription(type: PrivateCostType): string {
  return PRIVATE_COST_TYPES.find(entry => entry.key === type)?.label ?? 'Other';
}

/**
 * Reads the category back from a saved note, including the older
 * "Internal cost (labor wages)" wording. Returns null for a custom note.
 */
export function privateCostTypeFromDescription(description?: string | null): PrivateCostType | null {
  const text = (description ?? '').trim().toLowerCase();
  if (!text) return null;
  const legacy = text.match(/^internal cost \((.+)\)$/);
  const name = (legacy ? legacy[1] : text)!.replace(/_/g, ' ');
  if (name === 'wages' || name === 'labor wages') return 'labor_wages';
  if (name === 'subcontractor' || name === 'sub') return 'subcontractor';
  if (name === 'materials') return 'materials';
  if (name === 'equipment') return 'equipment';
  if (name === 'other') return 'other';
  return null;
}

/** Plain label for a private cost row; custom notes are shown as written. */
export function privateCostLabel(description?: string | null): string {
  const type = privateCostTypeFromDescription(description);
  if (type) return privateCostDescription(type);
  return (description ?? '').trim() || 'Private cost';
}
