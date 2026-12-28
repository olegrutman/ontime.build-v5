import { TypedSheet, SheetSection, SheetTotal, sheetDate } from '@/components/documents/TypedSheet';
import type { ChangeOrder } from '@/types/changeOrder';

export interface TypedScopeItem { id: string; name: string; description: string | null; location: string | null; review: string; amount?: number | undefined; hours?: number | undefined }
export function TypedCOSheet({ co, projectName, siteAddress, from, to, status, items, total, totalLabel, materials, equipment, materialResponsible, equipmentResponsible }: {
  co: ChangeOrder; projectName: string; siteAddress: string; from: string; to: string; status: string; items: TypedScopeItem[];
  total?: number | undefined; totalLabel: string; materials: { id: string; description: string; quantity: number; uom: string }[];
  equipment: { id: string; description: string; duration_note: string | null }[]; materialResponsible: string; equipmentResponsible: string;
}) {
  return <TypedSheet title={co.document_type === 'WO' ? 'Work Order' : 'Change Order'} number={co.co_number || '—'} status={status} signatures={['Requested by', 'Approved by']}
    fields={[
      { label: 'Project', value: projectName }, { label: 'Created', value: sheetDate(co.created_at) },
      { label: 'Jobsite address', value: siteAddress || '—' },
      { label: 'Pricing from', value: from }, { label: 'Pricing to', value: to },
      { label: 'Pricing model', value: co.pricing_type === 'fixed' ? 'Fixed Price' : co.pricing_type === 'nte' ? 'Not-to-Exceed' : 'Time & Materials' },
      { label: 'Location', value: co.location_tag || '—' },
    ]}>
    {co.title && <SheetSection title="Order description"><p className="whitespace-pre-wrap break-words text-sm">{co.title}</p></SheetSection>}
    <SheetSection title="01 · Scope of work">
      <ol className="divide-y divide-border">{items.map((item, index) => <li key={item.id} className="py-3 break-words [overflow-wrap:anywhere]">
        <p className="text-sm font-semibold">{index + 1}. {item.name}</p>
        {item.location && <p className="mt-1 text-xs text-muted-foreground">{item.location}</p>}
        {item.description && <p className="mt-2 whitespace-pre-wrap text-sm">{item.description}</p>}
        <p className="mt-2 text-xs text-muted-foreground">{item.review}</p>
        <dl className="mt-2">{item.amount != null && <SheetTotal label="Current labor price" value={item.amount} />}{item.hours != null && item.hours > 0 && <div className="flex flex-wrap justify-between gap-2 text-sm"><dt>Hours logged</dt><dd className="font-mono">{item.hours}</dd></div>}</dl>
      </li>)}</ol>
      {!items.length && <p className="text-sm text-muted-foreground">No scope items.</p>}
      {total != null && <dl className="ml-auto mt-4 max-w-sm border-t-2 border-command pt-3"><SheetTotal label={totalLabel} value={total} /></dl>}
    </SheetSection>
    <SheetSection title="02 · Materials & equipment">
      <p className="mb-2 text-sm font-semibold">Materials · {materialResponsible}</p>
      {materials.map(item => <p key={item.id} className="mb-2 break-words text-sm">{item.description} · <span className="font-mono">{item.quantity} {item.uom}</span></p>)}
      {!materials.length && <p className="text-sm text-muted-foreground">No materials recorded.</p>}
      <p className="mb-2 mt-4 text-sm font-semibold">Equipment · {equipmentResponsible}</p>
      {equipment.map(item => <p key={item.id} className="mb-2 break-words text-sm">{item.description}{item.duration_note ? ` · ${item.duration_note}` : ''}</p>)}
      {!equipment.length && <p className="text-sm text-muted-foreground">No equipment recorded.</p>}
    </SheetSection>
    {co.reason_note && <SheetSection title="03 · Clarifications"><p className="whitespace-pre-wrap break-words text-sm">{co.reason_note}</p></SheetSection>}
  </TypedSheet>;
}