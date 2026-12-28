import { useMemo, useState } from 'react';
import { Link, useSearchParams } from '@/lib/router-compat';
import { Download, Search, ExternalLink, Upload } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCurrencyPrecise } from '@/lib/utils';
import { useAccountingRegister } from '@/hooks/useAccountingRegister';
import { summarizeTotals, filterRows, presetRange, toCsv, dateKey, type DatePreset, type RegisterDateField, type RegisterKind } from '@/lib/accountingRegister';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EquipmentInvoiceUploadPanel } from '@/components/project/EquipmentInvoiceUploadPanel';
import { equipmentUploadOrgType } from '@/lib/equipmentInvoice';

const PRESETS: { value: DatePreset; label: string }[] = [
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'last-30', label: 'Last 30 days' },
  { value: 'quarter', label: 'Quarter to date' },
  { value: 'year', label: 'Year to date' },
  { value: 'all', label: 'All dates' },
];

const DATE_FIELDS: Record<RegisterKind, { value: RegisterDateField; label: string }[]> = {
  invoices: [
    { value: 'created', label: 'Created date' }, { value: 'submitted', label: 'Submitted date' },
    { value: 'approved', label: 'Approved date' }, { value: 'paid', label: 'Paid date' },
  ],
  orders: [
    { value: 'created', label: 'Created date' }, { value: 'submitted', label: 'Submitted date' }, { value: 'approved', label: 'Approved date' },
  ],
  'purchase-orders': [
    { value: 'created', label: 'Created date' }, { value: 'submitted', label: 'Sent date' },
    { value: 'approved', label: 'Approved date' }, { value: 'paid', label: 'Delivered date' },
  ],
};

const TITLES: Record<RegisterKind, string> = { invoices: 'Invoices', orders: 'Change & work orders', 'purchase-orders': 'Purchase orders' };
const ALL = '__all';

function prettyStatus(s: string) {
  return s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase());
}
function fmtDate(iso?: string | null) {
  const d = dateKey(iso);
  if (!d) return '—';
  return new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function AccountingRegister({ kind, orgId, orgType }: { kind: RegisterKind; orgId?: string | undefined; orgType: string | null }) {
  const [params, setParams] = useSearchParams();
  const [equipmentUploadOpen, setEquipmentUploadOpen] = useState(false);
  const equipmentOrgType = equipmentUploadOrgType(orgType);
  const set = (k: string, v: string | null) => setParams(prev => { const n = new URLSearchParams(prev); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });

  const preset = (params.get('range') as DatePreset | 'custom') || 'this-month';
  const field = (params.get('by') as RegisterDateField) || 'created';
  const validField = DATE_FIELDS[kind].some(f => f.value === field) ? field : 'created';
  const range = preset === 'custom' ? { from: params.get('from') || undefined, to: params.get('to') || undefined } : presetRange(preset);
  const projectId = params.get('project') || '';
  const status = params.get('status') || '';
  const direction = params.get('dir') || '';
  const search = params.get('q') || '';

  const { data, isLoading, error } = useAccountingRegister(kind, orgId, orgType);
  const rows = data || [];
  const projects = useMemo(() => [...new Map(rows.map(r => [r.projectId, r.projectName])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [rows]);
  const statuses = useMemo(() => [...new Set(rows.map(r => r.status))].sort(), [rows]);
  const filtered = useMemo(() => {
    const out = filterRows(rows, { field: validField, ...range, projectId, status, direction, search });
    return out.sort((a, b) => (dateKey(b.dates[validField]) || '').localeCompare(dateKey(a.dates[validField]) || ''));
  }, [rows, validField, range.from, range.to, projectId, status, direction, search]);
  const sums = useMemo(() => summarizeTotals(filtered), [filtered]);
  const totals = sums.total;
  const hasAmounts = filtered.some(r => r.total !== null);

  const exportCsv = () => {
    const blob = new Blob([toCsv(filtered, validField)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${kind}-${range.from || 'all'}-to-${range.to || 'today'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-2xl border bg-card p-3 sm:p-4 space-y-3" aria-label={TITLES[kind]}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xl font-bold">{TITLES[kind]}</h2>
          <p className="text-xs text-muted-foreground">Across all your projects · pick dates, then export for QuickBooks or your accounting software.</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {kind === 'invoices' && orgId && equipmentOrgType && (
            <Button size="sm" variant="outline" onClick={() => setEquipmentUploadOpen(true)} className="shrink-0">
              <Upload className="h-4 w-4 mr-1.5" /> Upload equipment invoice
            </Button>
          )}
          <Button size="sm" onClick={exportCsv} disabled={!filtered.length} className="shrink-0">
            <Download className="h-4 w-4 mr-1.5" /> Export CSV ({filtered.length})
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-2">
        <Select value={preset} onValueChange={v => set('range', v)}>
          <SelectTrigger aria-label="Date range"><SelectValue /></SelectTrigger>
          <SelectContent>
            {PRESETS.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
            <SelectItem value="custom">Custom dates</SelectItem>
          </SelectContent>
        </Select>
        <Select value={validField} onValueChange={v => set('by', v)}>
          <SelectTrigger aria-label="Date to search by"><SelectValue /></SelectTrigger>
          <SelectContent>{DATE_FIELDS[kind].map(f => <SelectItem key={f.value} value={f.value}>By {f.label.toLowerCase()}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={projectId || ALL} onValueChange={v => set('project', v === ALL ? null : v)}>
          <SelectTrigger aria-label="Project"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All projects</SelectItem>
            {projects.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={status || ALL} onValueChange={v => set('status', v === ALL ? null : v)}>
          <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {statuses.map(s => <SelectItem key={s} value={s}>{prettyStatus(s)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={direction || ALL} onValueChange={v => set('dir', v === ALL ? null : v)}>
          <SelectTrigger aria-label="Direction"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Sent & received</SelectItem>
            <SelectItem value="Sent">Sent</SelectItem>
            <SelectItem value="Received">Received</SelectItem>
          </SelectContent>
        </Select>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input aria-label="Search" placeholder="Search number, company…" value={search} onChange={e => set('q', e.target.value || null)} className="pl-8" />
        </div>
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" aria-label="From date" value={params.get('from') || ''} onChange={e => set('from', e.target.value || null)} className="w-auto" />
          <span className="text-xs text-muted-foreground">to</span>
          <Input type="date" aria-label="To date" value={params.get('to') || ''} onChange={e => set('to', e.target.value || null)} className="w-auto" />
        </div>
      )}

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>{range.from || range.to ? `${fmtDate(range.from)} – ${fmtDate(range.to)}` : 'All dates'}</span>
        <span>{filtered.length} {filtered.length === 1 ? 'record' : 'records'}</span>
      </div>

      {!isLoading && !error && hasAmounts && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" data-testid="register-totals">
          <div className="rounded-xl border bg-muted/40 p-3">
            <p className="text-[0.7rem] uppercase tracking-wide font-semibold text-muted-foreground">Total · {filtered.length} {filtered.length === 1 ? 'record' : 'records'}</p>
            <p className="font-mono text-xl font-bold">{formatCurrencyPrecise(totals)}</p>
          </div>
          {direction !== 'Received' && (
            <div className="rounded-xl border p-3">
              <p className="text-[0.7rem] uppercase tracking-wide font-semibold text-muted-foreground">Sent (you billed) · {sums.sentCount}</p>
              <p className="font-mono text-lg font-bold">{formatCurrencyPrecise(sums.sent)}</p>
            </div>
          )}
          {direction !== 'Sent' && (
            <div className="rounded-xl border p-3">
              <p className="text-[0.7rem] uppercase tracking-wide font-semibold text-muted-foreground">Received (billed to you) · {sums.receivedCount}</p>
              <p className="font-mono text-lg font-bold">{formatCurrencyPrecise(sums.received)}</p>
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">{[1, 2, 3].map(i => <Skeleton key={i} className="h-12 rounded-xl" />)}</div>
      ) : error ? (
        <p className="text-sm text-destructive">We couldn't load these records. Please refresh and try again.</p>
      ) : !filtered.length ? (
        <p className="text-sm text-muted-foreground py-8 text-center">Nothing found for these dates and filters.</p>
      ) : (
        <>
          {/* Phone: cards */}
          <ul className="md:hidden space-y-2">
            {filtered.map(r => (
              <li key={r.id}>
                <Link to={r.href} className="block rounded-xl border p-3 hover:bg-muted/50">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm break-words">{r.number}</p>
                      <p className="text-xs text-muted-foreground break-words">{r.projectName}{r.counterparty ? ` · ${r.counterparty}` : ''}</p>
                    </div>
                    <span className="font-mono text-sm font-semibold shrink-0">{r.total === null ? '—' : formatCurrencyPrecise(r.total)}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span>{fmtDate(r.dates[validField])}</span>
                    <Badge variant="outline" className="text-[10px]">{r.direction}</Badge>
                    <Badge variant="secondary" className="text-[10px]">{prettyStatus(r.status)}</Badge>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {/* Desktop: table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[0.7rem] uppercase tracking-wide text-muted-foreground border-b">
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="py-2 pr-3 font-semibold">Number</th>
                  <th className="py-2 pr-3 font-semibold">Project</th>
                  <th className="py-2 pr-3 font-semibold">Company</th>
                  <th className="py-2 pr-3 font-semibold">Direction</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 font-semibold text-right">Total</th>
                  <th className="py-2 w-8"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(r.dates[validField])}</td>
                    <td className="py-2 pr-3">
                      <p className="font-semibold">{r.number}</p>
                      {r.description && <p className="text-xs text-muted-foreground line-clamp-1">{r.description}</p>}
                    </td>
                    <td className="py-2 pr-3">{r.projectName}</td>
                    <td className="py-2 pr-3">{r.counterparty || '—'}</td>
                    <td className="py-2 pr-3"><Badge variant="outline">{r.direction}</Badge></td>
                    <td className="py-2 pr-3"><Badge variant="secondary">{prettyStatus(r.status)}</Badge></td>
                    <td className="py-2 pr-3 text-right font-mono font-semibold whitespace-nowrap">{r.total === null ? '—' : formatCurrencyPrecise(r.total)}</td>
                    <td className="py-2"><Link to={r.href} aria-label={`Open ${r.number}`} className="text-muted-foreground hover:text-foreground"><ExternalLink className="h-4 w-4" /></Link></td>
                  </tr>
                ))}
              </tbody>
              {hasAmounts && (
                <tfoot>
                  <tr className="border-t-2 font-semibold">
                    <td colSpan={6} className="py-2 pr-3 text-right uppercase text-[0.7rem] tracking-wide text-muted-foreground">Total ({filtered.length})</td>
                    <td className="py-2 pr-3 text-right font-mono font-bold whitespace-nowrap">{formatCurrencyPrecise(totals)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      )}

      {orgId && equipmentOrgType && (
        <Dialog open={equipmentUploadOpen} onOpenChange={setEquipmentUploadOpen}>
          <DialogContent className="max-h-[90dvh] w-[calc(100vw-1rem)] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Upload equipment invoice</DialogTitle>
              <DialogDescription>AI reads the PDF and suggests the project. Review the details before saving a private equipment cost.</DialogDescription>
            </DialogHeader>
            <EquipmentInvoiceUploadPanel orgId={orgId} orgType={equipmentOrgType} onSaved={() => setEquipmentUploadOpen(false)} />
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
