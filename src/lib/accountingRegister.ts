// Cross-project accounting register helpers (pure, no React).
export type RegisterKind = 'invoices' | 'orders' | 'purchase-orders';
export type RegisterDateField = 'created' | 'submitted' | 'approved' | 'paid';

export interface RegisterRow {
  id: string;
  kind: RegisterKind;
  number: string;
  description: string;
  projectId: string;
  projectName: string;
  counterparty: string;
  direction: 'Sent' | 'Received' | 'Internal';
  status: string;
  net: number | null;
  tax: number | null;
  total: number | null;
  dates: Partial<Record<RegisterDateField, string | null>>;
  href: string;
}

export function dateKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  return iso.slice(0, 10);
}

/** Rows whose chosen date falls within [from, to] (inclusive, YYYY-MM-DD). Rows without that date are excluded when a range is set. */
export function filterRows(
  rows: RegisterRow[],
  opts: { field: RegisterDateField; from?: string | undefined; to?: string | undefined; projectId?: string | undefined; status?: string | undefined; direction?: string | undefined; search?: string | undefined },
): RegisterRow[] {
  const q = (opts.search || '').trim().toLowerCase();
  return rows.filter((r) => {
    const d = dateKey(r.dates[opts.field]);
    if ((opts.from || opts.to) && !d) return false;
    if (opts.from && d! < opts.from) return false;
    if (opts.to && d! > opts.to) return false;
    if (opts.projectId && r.projectId !== opts.projectId) return false;
    if (opts.status && r.status !== opts.status) return false;
    if (opts.direction && r.direction !== opts.direction) return false;
    if (q && !`${r.number} ${r.description} ${r.counterparty} ${r.projectName}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

function pad(n: number) { return String(n).padStart(2, '0'); }
function ymd(d: Date) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

export type DatePreset = 'this-month' | 'last-month' | 'last-30' | 'quarter' | 'year' | 'all';
export function presetRange(preset: DatePreset, now = new Date()): { from?: string | undefined; to?: string | undefined } {
  const y = now.getFullYear(), m = now.getMonth();
  switch (preset) {
    case 'this-month': return { from: ymd(new Date(y, m, 1)), to: ymd(new Date(y, m + 1, 0)) };
    case 'last-month': return { from: ymd(new Date(y, m - 1, 1)), to: ymd(new Date(y, m, 0)) };
    case 'last-30': { const f = new Date(now); f.setDate(f.getDate() - 29); return { from: ymd(f), to: ymd(now) }; }
    case 'quarter': return { from: ymd(new Date(y, Math.floor(m / 3) * 3, 1)), to: ymd(now) };
    case 'year': return { from: ymd(new Date(y, 0, 1)), to: ymd(now) };
    default: return {};
  }
}

function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'number' ? v.toFixed(2) : v;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** QuickBooks-friendly CSV (MM/DD/YYYY dates) of exactly the given rows. */
export function toCsv(rows: RegisterRow[], field: RegisterDateField): string {
  const header = ['Date', 'Reference', 'Project/Job', 'Customer/Vendor', 'Direction', 'Description', 'Status', 'Amount', 'Tax', 'Total'];
  const lines = rows.map((r) => {
    const d = dateKey(r.dates[field]);
    const date = d ? `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}` : '';
    return [date, r.number, r.projectName, r.counterparty, r.direction, r.description, r.status, r.net, r.tax, r.total].map(csvCell).join(',');
  });
  return [header.join(','), ...lines].join('\n');
}

/** Sums filtered register rows, split by direction; rows without an amount are skipped. */
export function summarizeTotals(rows: { total: number | null; direction: string }[]) {
  const out = { total: 0, sent: 0, received: 0, sentCount: 0, receivedCount: 0 };
  for (const r of rows) {
    if (r.total === null) continue;
    out.total += r.total;
    if (r.direction === 'Sent') { out.sent += r.total; out.sentCount++; }
    else if (r.direction === 'Received') { out.received += r.total; out.receivedCount++; }
  }
  return out;
}
