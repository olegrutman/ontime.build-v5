import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from '@/lib/router-compat';
import { format } from 'date-fns';
import {
  ArrowRight,
  CalendarRange,
  Camera,
  ClipboardList,
  FileText,
  Loader2,
  Package,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { SheetSection, TypedSheet, sheetMoney } from '@/components/documents/TypedSheet';
import { useSignedUrl } from '@/hooks/useSignedUrl';
import { invoiceDetailHref } from '@/lib/invoiceNavigation';
import { cn } from '@/lib/utils';
import { PeriodNarrative } from './PeriodNarrative';
import {
  PERIOD_PRESETS,
  type PeriodDateRange,
  type PeriodPreset,
  formatPeriodDate,
  isValidPeriodRange,
  presetForRange,
  rangeForPreset,
} from '@/lib/periodSummary';

const db = supabase as any;
const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const money = (value: number | null | undefined) => sheetMoney(Number(value || 0));
const quantity = (value: number | null | undefined) => numberFormat.format(Number(value || 0));
const words = (value: string | null | undefined) => (value || 'Not recorded')
  .replace(/_/g, ' ')
  .replace(/\b\w/g, letter => letter.toUpperCase());

interface CompanyRollup {
  org_id: string;
  company_name: string;
  report_count: number;
  active_days: number;
  update_count: number;
  hours: number;
}

interface FieldItem {
  id: string;
  report_id: string;
  kind?: string | undefined;
  description: string;
  location?: string | null | undefined;
  date: string;
  company_name: string;
  status?: string | undefined;
  quantity?: number | null | undefined;
  unit?: string | null | undefined;
}

interface OrderRow {
  id: string;
  number?: string | null | undefined;
  title?: string | null | undefined;
  status: string;
  document_type: 'CO' | 'WO';
  pricing_type?: string | null | undefined;
  activity_date: string;
  value?: number | null | undefined;
  counterparty: string;
}

interface InvoiceRow {
  id: string;
  number?: string | null | undefined;
  status: string;
  direction: 'Sent' | 'Received';
  total: number;
  activity_date: string;
  counterparty: string;
}

interface PeriodPhoto {
  id: string;
  source: 'field_report' | 'site_notes';
  storage_path: string;
  caption?: string | null | undefined;
  tag?: string | null | undefined;
  date: string;
  company_name: string;
}

interface PeriodSummaryData {
  viewer: {
    org_id: string;
    org_type: string;
    company_name: string;
    show_order_amounts: boolean;
  };
  field: {
    report_count: number;
    reported_days: number;
    hours: number;
    update_count: number;
    blocker_count: number;
    companies: CompanyRollup[];
    work_items: FieldItem[];
    blockers: FieldItem[];
    materials: FieldItem[];
  };
  site: {
    site_note_days: number;
    delay_hours: number;
    safety_incident_count: number;
    delivery_count: number;
    average_headcount: number;
    weather: { condition: string; days: number }[];
    delays: { cause: string; hours: number; entries: number }[];
    safety_incidents: { date: string; type: string; notes?: string | null | undefined }[];
    deliveries: { id: string; date: string; status: string; notes?: string | null | undefined; po_number?: string | null | undefined }[];
    notes: { date: string; notes: string }[];
  };
  orders: {
    created_count: number;
    submitted_count: number;
    approved_count: number;
    completed_count: number;
    approved_value: number | null;
    orders: OrderRow[];
  };
  invoices: {
    sent_count: number;
    sent_total: number;
    received_count: number;
    received_total: number;
    payments_received: number;
    payments_made: number;
    invoices: InvoiceRow[];
  };
  photos: PeriodPhoto[];
}

function ReportMetric({ label, value, note }: { label: string; value: string; note?: string | undefined }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-accent/50 p-4">
      <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-2 break-words font-heading text-3xl font-bold leading-none">{value}</p>
      {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function EmptySection({ children }: { children: string }) {
  return <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">{children}</p>;
}

function PeriodPhotoTile({ photo, onOpen }: { photo: PeriodPhoto; onOpen: () => void }) {
  const bucket = photo.source === 'field_report' ? 'field-report-photos' : 'daily-log-photos';
  const url = useSignedUrl(bucket, photo.storage_path);
  return (
    <button type="button" onClick={onOpen} className="group min-w-0 text-left" aria-label={`Open photo from ${formatPeriodDate(photo.date)}`}>
      <span className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
        {url ? (
          <img src={url} alt={photo.caption || `Jobsite progress ${formatPeriodDate(photo.date)}`} className="h-full w-full object-cover" loading="lazy" />
        ) : <Camera className="h-6 w-6 text-muted-foreground" />}
      </span>
      <span className="mt-1 block truncate text-xs font-semibold">{formatPeriodDate(photo.date)}</span>
      <span className="block truncate text-xs text-muted-foreground">{photo.caption || photo.company_name}</span>
    </button>
  );
}

function LargePeriodPhoto({ photo }: { photo: PeriodPhoto }) {
  const bucket = photo.source === 'field_report' ? 'field-report-photos' : 'daily-log-photos';
  const url = useSignedUrl(bucket, photo.storage_path);
  return url ? (
    <img src={url} alt={photo.caption || 'Jobsite report'} className="max-h-[75vh] w-full rounded-lg object-contain" />
  ) : <div className="flex h-48 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
}

function PeriodPhotoGallery({ photos }: { photos: PeriodPhoto[] }) {
  const [selected, setSelected] = useState<PeriodPhoto | null>(null);
  if (!photos.length) return <EmptySection>No jobsite photos were recorded in this period.</EmptySection>;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {photos.map(photo => <PeriodPhotoTile key={`${photo.source}-${photo.id}`} photo={photo} onOpen={() => setSelected(photo)} />)}
      </div>
      <Dialog open={!!selected} onOpenChange={open => !open && setSelected(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Jobsite photo</DialogTitle>
            <DialogDescription>{selected ? `${formatPeriodDate(selected.date)} · ${selected.company_name}` : ''}</DialogDescription>
          </DialogHeader>
          {selected && <LargePeriodPhoto photo={selected} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PeriodSummaryPanel({
  projectId,
  projectName,
  projectAddress,
  onOpenReport,
}: {
  projectId: string;
  projectName: string;
  projectAddress?: string | undefined;
  onOpenReport: (reportId: string) => void;
}) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const currentMonth = rangeForPreset('this-month');
  const range: PeriodDateRange = {
    start: params.get('from') || currentMonth.start,
    end: params.get('to') || currentMonth.end,
  };
  const valid = isValidPeriodRange(range);
  const activePreset = presetForRange(range);
  const activePresetLabel = PERIOD_PRESETS.find(preset => preset.value === activePreset)?.label;

  const setRange = (next: PeriodDateRange) => {
    setParams(previous => {
      const updated = new URLSearchParams(previous);
      updated.set('view', 'period');
      updated.set('from', next.start);
      updated.set('to', next.end);
      updated.delete('report');
      return updated;
    });
  };

  const summaryQuery = useQuery({
    queryKey: ['project-period-summary', projectId, range.start, range.end, user?.id],
    enabled: !!user && valid,
    queryFn: async () => {
      const { data, error } = await db.rpc('get_project_period_summary', {
        _project_id: projectId,
        _start_date: range.start,
        _end_date: range.end,
      });
      if (error) throw error;
      return data as PeriodSummaryData;
    },
  });

  const data = summaryQuery.data;
  const periodLabel = `${formatPeriodDate(range.start)} – ${formatPeriodDate(range.end)}`;

  return (
    <div className="min-w-0 space-y-4">
      <section className="no-print rounded-2xl border border-border bg-card p-4 shadow-sm" aria-label="Summary report dates">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold"><CalendarRange className="h-4 w-4 shrink-0 text-muted-foreground" />Choose the reporting period</p>
            <p className="mt-1 text-xs text-muted-foreground">The current month is selected automatically. Choose any start and end date for a custom report.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => summaryQuery.refetch()} disabled={!valid || summaryQuery.isFetching}>
            <RefreshCw className={cn(summaryQuery.isFetching && 'animate-spin')} />Refresh report
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Date presets">
          {PERIOD_PRESETS.map(preset => (
            <Button
              key={preset.value}
              type="button"
              size="sm"
              variant={activePreset === preset.value ? 'default' : 'outline'}
              aria-pressed={activePreset === preset.value}
              onClick={() => setRange(rangeForPreset(preset.value as PeriodPreset))}
            >
              {preset.label}
            </Button>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="summary-start">Start date</Label>
            <Input id="summary-start" type="date" value={range.start} max={range.end} onChange={event => setRange({ ...range, start: event.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="summary-end">End date</Label>
            <Input id="summary-end" type="date" value={range.end} min={range.start} onChange={event => setRange({ ...range, end: event.target.value })} />
          </div>
        </div>
        {!valid && <p className="mt-3 text-sm text-destructive">Choose a valid start date on or before the end date.</p>}
      </section>

      {!valid ? null : summaryQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border bg-card py-20 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Building your project summary…</div>
      ) : summaryQuery.isError ? (
        <div className="space-y-3 rounded-2xl border bg-card p-6">
          <p className="font-semibold">Could not build the summary report.</p>
          <p className="text-sm text-muted-foreground">No project records were changed. Check your connection and try again.</p>
          <Button variant="outline" onClick={() => summaryQuery.refetch()}>Try again</Button>
        </div>
      ) : data ? (
        <TypedSheet
          title="Project Summary"
          number={periodLabel}
          status={activePresetLabel || 'Custom period'}
          fields={[
            { label: 'Project', value: projectName },
            { label: 'Project address', value: projectAddress || 'Not recorded' },
            { label: 'Prepared for', value: data.viewer.company_name },
            { label: 'Generated', value: format(new Date(), 'MMM d, yyyy') },
          ]}
          signatures={['Project manager', 'Company representative']}
        >
          <SheetSection title="Period at a glance">
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <ReportMetric label="Reported days" value={quantity(data.field.reported_days)} note={`${quantity(data.field.report_count)} company reports`} />
              <ReportMetric label="Reported hours" value={`${quantity(data.field.hours)} h`} note="Field reports · not payroll" />
              <ReportMetric label="Orders approved" value={quantity(data.orders.approved_count)} note={data.viewer.show_order_amounts ? `${money(data.orders.approved_value)} approved value` : 'Order prices are private'} />
              <ReportMetric label="Invoices sent" value={money(data.invoices.sent_total)} note={`${quantity(data.invoices.sent_count)} submitted in this period`} />
            </div>
          </SheetSection>

          <PeriodNarrative
            key={`${user?.id}:${projectId}:${data.viewer.org_id}:${range.start}:${range.end}`}
            projectId={projectId} orgId={data.viewer.org_id} start={range.start} end={range.end}
            recordsUpdatedAt={summaryQuery.dataUpdatedAt}
          />

          <SheetSection title="Financial activity">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-border p-4">
                <p className="font-heading text-xl font-bold uppercase">Sent by your company</p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex flex-wrap justify-between gap-2"><dt>Invoices submitted</dt><dd className="font-mono font-semibold">{quantity(data.invoices.sent_count)} · {money(data.invoices.sent_total)}</dd></div>
                  <div className="flex flex-wrap justify-between gap-2"><dt>Payments confirmed received</dt><dd className="font-mono font-semibold">{money(data.invoices.payments_received)}</dd></div>
                </dl>
              </div>
              <div className="rounded-2xl border border-border p-4">
                <p className="font-heading text-xl font-bold uppercase">Received by your company</p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex flex-wrap justify-between gap-2"><dt>Invoices received</dt><dd className="font-mono font-semibold">{quantity(data.invoices.received_count)} · {money(data.invoices.received_total)}</dd></div>
                  <div className="flex flex-wrap justify-between gap-2"><dt>Payments confirmed made</dt><dd className="font-mono font-semibold">{money(data.invoices.payments_made)}</dd></div>
                </dl>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Invoice totals include tax. Sent and received activity is counted once per invoice; paid invoices remain in payment history rather than pending balances.</p>
            <div className="mt-4">
              <p className="mb-2 font-mono text-xs font-semibold uppercase text-muted-foreground">Invoice register</p>
              {data.invoices.invoices.length ? (
                <ul className="divide-y divide-border rounded-xl border border-border px-3">
                  {data.invoices.invoices.map(invoice => (
                    <li key={invoice.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                      <Link to={invoiceDetailHref(projectId, invoice.id)} className="min-w-0 font-mono font-semibold underline decoration-border underline-offset-4">{invoice.number || 'Invoice'}</Link>
                      <span className="text-muted-foreground">{invoice.direction} · {invoice.counterparty}</span>
                      <span className="text-muted-foreground">{formatPeriodDate(invoice.activity_date)}</span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{words(invoice.status)}</span>
                      <span className="ml-auto font-mono font-semibold">{money(invoice.total)}</span>
                    </li>
                  ))}
                </ul>
              ) : <EmptySection>No invoice activity was recorded in this period.</EmptySection>}
            </div>
          </SheetSection>

          <SheetSection title="Change & work orders">
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <ReportMetric label="Created" value={quantity(data.orders.created_count)} />
              <ReportMetric label="Submitted" value={quantity(data.orders.submitted_count)} />
              <ReportMetric label="Approved" value={quantity(data.orders.approved_count)} note={data.viewer.show_order_amounts ? money(data.orders.approved_value) : 'Prices hidden'} />
              <ReportMetric label="Work completed" value={quantity(data.orders.completed_count)} />
            </div>
            <div className="mt-4">
              {data.orders.orders.length ? (
                <ul className="divide-y divide-border rounded-xl border border-border px-3">
                  {data.orders.orders.map(order => (
                    <li key={order.id} className="py-3">
                      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                        <Link to={`/project/${projectId}/change-orders/${order.id}`} className="min-w-0 flex-1">
                          <span className="block break-words text-sm font-semibold underline decoration-border underline-offset-4">{order.title || order.number || `${order.document_type === 'WO' ? 'Work order' : 'Change order'}`}</span>
                          <span className="mt-1 block font-mono text-xs text-muted-foreground">{order.number || order.id.slice(0, 8)}</span>
                        </Link>
                        {data.viewer.show_order_amounts && <span className="font-mono text-sm font-semibold">{money(order.value)}</span>}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{order.document_type === 'WO' ? 'Work order' : 'Change order'} · {words(order.pricing_type)}</span>
                        <span>{order.counterparty}</span>
                        <span>{formatPeriodDate(order.activity_date)}</span>
                        <span className="rounded-full bg-muted px-2 py-0.5">{words(order.status)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <EmptySection>No change or work order activity was recorded in this period.</EmptySection>}
            </div>
          </SheetSection>

          <SheetSection title="Work performed & workforce">
            {data.field.companies.length ? (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {data.field.companies.map(company => (
                  <div key={company.org_id} className="rounded-xl border border-border p-3">
                    <p className="flex items-center gap-2 text-sm font-semibold"><ClipboardList className="h-4 w-4 shrink-0 text-muted-foreground" />{company.company_name}</p>
                    <p className="mt-2 text-xs text-muted-foreground">{quantity(company.report_count)} reports · {quantity(company.active_days)} days · {quantity(company.update_count)} updates</p>
                    <p className="mt-1 font-mono text-sm font-semibold">{quantity(company.hours)} reported hours</p>
                  </div>
                ))}
              </div>
            ) : <EmptySection>No company field reports are available for this period.</EmptySection>}
            <div className="mt-4 space-y-3">
              {data.field.work_items.map(item => (
                <article key={item.id} className="border-b border-border pb-3 last:border-b-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted-foreground">
                    <span>{formatPeriodDate(item.date)}</span><span>·</span><span>{item.company_name}</span><span>·</span><span>{item.kind === 'extra_work' ? 'Extra work' : 'Progress'}</span>
                    <Button className="no-print ml-auto" variant="ghost" size="sm" onClick={() => onOpenReport(item.report_id)}>Open report<ArrowRight /></Button>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{item.description}</p>
                  {item.location && <p className="mt-1 text-xs text-muted-foreground">{item.location}</p>}
                </article>
              ))}
            </div>
            {data.site.average_headcount > 0 && <p className="mt-4 rounded-xl bg-accent/60 p-3 text-sm">Earlier site notes record an average of <strong>{quantity(data.site.average_headcount)} people on site</strong> on days with headcount entries.</p>}
          </SheetSection>

          <SheetSection title="Blockers & material requests">
            <div className="grid gap-5 lg:grid-cols-2">
              <div>
                <p className="mb-2 flex items-center gap-2 font-mono text-xs font-semibold uppercase text-muted-foreground"><TriangleAlert className="h-4 w-4" />Blocking problems · {quantity(data.field.blockers.length)}</p>
                {data.field.blockers.length ? data.field.blockers.map(item => (
                  <div key={item.id} className="mb-3 rounded-xl border border-border p-3 last:mb-0">
                    <p className="text-xs text-muted-foreground">{formatPeriodDate(item.date)} · {item.company_name} · {words(item.status)}</p>
                    <p className="mt-1 break-words text-sm">{item.description}</p>
                    {item.location && <p className="mt-1 text-xs text-muted-foreground">{item.location}</p>}
                  </div>
                )) : <EmptySection>No blocking problems were recorded.</EmptySection>}
              </div>
              <div>
                <p className="mb-2 flex items-center gap-2 font-mono text-xs font-semibold uppercase text-muted-foreground"><Package className="h-4 w-4" />Material requests · {quantity(data.field.materials.length)}</p>
                {data.field.materials.length ? data.field.materials.map(item => (
                  <div key={item.id} className="mb-3 rounded-xl border border-border p-3 last:mb-0">
                    <p className="text-xs text-muted-foreground">{formatPeriodDate(item.date)} · {item.company_name} · {words(item.status)}</p>
                    <p className="mt-1 break-words text-sm">{item.description}</p>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">{item.quantity != null ? `${quantity(item.quantity)} ${item.unit || ''}` : 'Quantity not recorded'}{item.location ? ` · ${item.location}` : ''}</p>
                  </div>
                )) : <EmptySection>No material requests were recorded.</EmptySection>}
              </div>
            </div>
          </SheetSection>

          <SheetSection title="Site conditions, safety & deliveries">
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <ReportMetric label="Delay hours" value={`${quantity(data.site.delay_hours)} h`} />
              <ReportMetric label="Safety incidents" value={quantity(data.site.safety_incident_count)} />
              <ReportMetric label="Deliveries" value={quantity(data.site.delivery_count)} />
              <ReportMetric label="Site-note days" value={quantity(data.site.site_note_days)} />
            </div>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="mb-2 font-mono text-xs font-semibold uppercase text-muted-foreground">Weather conditions</p>
                {data.site.weather.length ? <div className="flex flex-wrap gap-2">{data.site.weather.map(weather => <span key={weather.condition} className="rounded-full bg-muted px-3 py-1.5 text-xs">{words(weather.condition)} · {quantity(weather.days)} days</span>)}</div> : <p className="text-sm text-muted-foreground">No weather conditions recorded.</p>}
                <p className="mb-2 mt-5 font-mono text-xs font-semibold uppercase text-muted-foreground">Delay causes</p>
                {data.site.delays.length ? <ul className="space-y-1.5 text-sm">{data.site.delays.map(delay => <li key={delay.cause} className="flex justify-between gap-3"><span>{delay.cause} · {quantity(delay.entries)} entries</span><span className="font-mono font-semibold">{quantity(delay.hours)} h</span></li>)}</ul> : <p className="text-sm text-muted-foreground">No delays recorded.</p>}
              </div>
              <div>
                <p className="mb-2 font-mono text-xs font-semibold uppercase text-muted-foreground">Delivery register</p>
                {data.site.deliveries.length ? <ul className="space-y-2">{data.site.deliveries.map(delivery => <li key={delivery.id} className="rounded-xl border border-border p-3 text-sm"><p className="font-semibold">{delivery.po_number || 'Site delivery'} · {words(delivery.status)}</p><p className="mt-1 text-xs text-muted-foreground">{formatPeriodDate(delivery.date)}</p>{delivery.notes && <p className="mt-1 break-words text-xs">{delivery.notes}</p>}</li>)}</ul> : <p className="text-sm text-muted-foreground">No deliveries recorded.</p>}
              </div>
            </div>
            {data.site.safety_incidents.length > 0 && <div className="mt-5"><p className="mb-2 font-mono text-xs font-semibold uppercase text-muted-foreground">Safety record</p><ul className="space-y-2">{data.site.safety_incidents.map((incident, index) => <li key={`${incident.date}-${index}`} className="text-sm"><strong>{formatPeriodDate(incident.date)} · {words(incident.type)}</strong>{incident.notes && <p className="mt-1 text-muted-foreground">{incident.notes}</p>}</li>)}</ul></div>}
            {data.site.notes.length > 0 && <div className="mt-5"><p className="mb-2 font-mono text-xs font-semibold uppercase text-muted-foreground">General site notes</p>{data.site.notes.map(note => <div key={note.date} className="mb-3 border-b border-border pb-3 last:border-b-0"><p className="font-mono text-xs text-muted-foreground">{formatPeriodDate(note.date)}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm">{note.notes}</p></div>)}</div>}
          </SheetSection>

          <SheetSection title="Jobsite photo record">
            <PeriodPhotoGallery photos={data.photos} />
          </SheetSection>
        </TypedSheet>
      ) : (
        <div className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground"><FileText className="mb-2 h-5 w-5" />No summary is available for this period.</div>
      )}
    </div>
  );
}
