import type { ReactNode } from 'react';
import { LayoutList, FileText, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { format } from 'date-fns';

export type SheetView = 'standard' | 'typed';
export const sheetMoney = (value: number) => Number(value || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export function sheetDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : format(date, 'MMM d, yyyy');
}

export function SheetViewSwitch({ value, onChange }: { value: SheetView; onChange: (view: SheetView) => void }) {
  return <div className="no-print flex max-w-full flex-wrap gap-1 rounded-xl border border-border bg-card p-1 w-fit" aria-label="Document view">
    <Button className="min-h-11" size="sm" variant={value === 'standard' ? 'default' : 'ghost'} aria-pressed={value === 'standard'} onClick={() => onChange('standard')}><LayoutList className="h-4 w-4 shrink-0" />Standard view</Button>
    <Button className="min-h-11" size="sm" variant={value === 'typed' ? 'default' : 'ghost'} aria-pressed={value === 'typed'} onClick={() => onChange('typed')}><FileText className="h-4 w-4 shrink-0" />Typed sheet</Button>
  </div>;
}

export function TypedSheet({ title, number, status, fields, children, signatures, controls }: {
  title: string; number: string; status: string;
  fields: { label: string; value: string }[];
  children: ReactNode; signatures: string[]; controls?: ReactNode | undefined;
}) {
  return <div className="min-w-0 bg-muted/40 p-2 sm:p-5 lg:p-8">
    <div className="no-print mx-auto mb-4 flex max-w-[900px] flex-wrap justify-between gap-3">
      {controls}<Button className="min-h-11 ml-auto" variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" />Print / Save PDF</Button>
    </div>
    <article className="field-report-print typed-document mx-auto w-full max-w-[900px] border border-border bg-card text-card-foreground shadow-lg" aria-label={`Typed ${title.toLowerCase()} ${number}`}>
      <header className="border-b-[3px] border-command px-4 py-6 sm:px-9">
        <p className="font-mono text-xs font-semibold uppercase text-muted-foreground">Ontime.build</p>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0"><h2 className="font-heading text-4xl font-bold uppercase sm:text-5xl">{title}</h2><p className="mt-2 break-words [overflow-wrap:anywhere] font-mono text-sm">{number}</p></div>
          <p className="max-w-full border-2 border-command px-3 py-2 font-heading text-xl font-bold uppercase break-words">{status}</p>
        </div>
      </header>
      <dl className="grid grid-cols-1 border-b border-border sm:grid-cols-2">
        {fields.map(field => <div key={field.label} className="min-w-0 border-b border-r border-border px-4 py-3 sm:px-9"><dt className="font-mono text-xs uppercase text-muted-foreground">{field.label}</dt><dd className="mt-1 break-words [overflow-wrap:anywhere] text-sm font-semibold">{field.value || '—'}</dd></div>)}
      </dl>
      {children}
      <footer className="grid gap-6 border-t border-border px-4 py-8 sm:grid-cols-2 sm:px-9">
        {signatures.map(label => <div key={label}><div className="h-10 border-b border-foreground/60" /><p className="mt-2 font-mono text-xs text-muted-foreground">{label} · Signature / Date</p></div>)}
      </footer>
    </article>
  </div>;
}

export function SheetSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-b border-border px-4 py-5 sm:px-9"><h3 className="mb-3 font-heading text-xl font-bold uppercase">{title}</h3>{children}</section>;
}

export function SheetTotal({ label, value }: { label: string; value: number }) {
  return <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-1 text-sm"><dt>{label}</dt><dd className="font-mono font-semibold whitespace-nowrap">{sheetMoney(value)}</dd></div>;
}