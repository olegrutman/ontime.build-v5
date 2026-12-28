import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useSearchParams } from '@/lib/router-compat';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { AppLayout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { StatusPill } from '@/components/ui/status-pill';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { RequestRuleEditor } from '@/components/field-reports/requests/RequestRuleEditor';
import {
  blankDraft, draftFromRule, formatDays, formatHour, kindLabel, mountainDow, mountainTime, optionsWithoutRule, ruleStatus, textsNotSetUp,
  type RequestOption, type RequestRule, type RuleDraft,
} from '@/lib/fieldReportRequests';

const db = supabase as any;
type Tab = 'sent' | 'received' | 'history';
type HistoryRow = { id: string; direction: 'sent' | 'received'; sent_at: string; step: string; outcome: string; recipients: number; project_name: string; org_name: string; target_org_name: string };

const wide = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(min-width: 1280px)') : null;
function useWide() {
  return useSyncExternalStore(
    (cb) => { wide?.addEventListener('change', cb); return () => wide?.removeEventListener('change', cb); },
    () => wide?.matches ?? false,
    () => false,
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

function Cell({ label, children, className }: { label: string; children: React.ReactNode; className?: string | undefined }) {
  return (
    <div className={cn('min-w-0', className)}>
      <p className="text-[0.7rem] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="break-words text-sm font-semibold">{children}</div>
    </div>
  );
}

function historyText(row: HistoryRow) {
  const step = row.step === 'followup' ? 'Second request' : 'Request';
  if (row.outcome === 'skipped_submitted') return `${step} skipped — report already in`;
  if (row.outcome === 'no_recipients') return `${step} not sent — nobody set up to receive it`;
  return `${step} sent to ${row.recipients} ${row.recipients === 1 ? 'person' : 'people'}`;
}

/** A company's own setup of what it asks the companies it hired, and what is asked of it. */
export default function FieldReportRequests() {
  const qc = useQueryClient();
  const isWide = useWide();
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState<RuleDraft | null>(null);
  const [busy, setBusy] = useState(false);

  const rulesQuery = useQuery<RequestRule[]>({
    queryKey: ['field-report-request-rules'],
    queryFn: async () => { const { data, error } = await db.rpc('list_field_report_request_rules'); if (error) throw error; return data || []; },
  });
  const optionsQuery = useQuery<RequestOption[]>({
    queryKey: ['field-report-request-options'],
    queryFn: async () => { const { data, error } = await db.rpc('field_report_request_options'); if (error) throw error; return data || []; },
  });
  const rules = rulesQuery.data ?? [];
  const options = optionsQuery.data ?? [];
  const sent = rules.filter((r) => r.direction === 'sent');
  const received = rules.filter((r) => r.direction === 'received');
  const loading = rulesQuery.isLoading || optionsQuery.isLoading;

  const requested = params.get('tab') as Tab | null;
  const tab: Tab = requested ?? (!loading && !options.length && received.length ? 'received' : 'sent');
  const job = params.get('job') ?? '';
  const editId = params.get('edit');

  const historyQuery = useQuery<HistoryRow[]>({
    queryKey: ['field-report-request-history'],
    enabled: tab === 'history',
    queryFn: async () => { const { data, error } = await db.rpc('list_field_report_request_history'); if (error) throw error; return data || []; },
  });

  const patch = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };

  // The address decides which request is open; the draft holds unsaved edits for it.
  useEffect(() => {
    if (!editId) { setDraft(null); return; }
    if (draft && (draft.id ?? 'new') === editId) return;
    if (editId === 'new') {
      const preset = options.find((o) => o.project_id === params.get('project') && o.target_org_id === params.get('company'));
      setDraft(blankDraft(preset ?? (options.length === 1 ? options[0] : undefined)));
    } else {
      const rule = sent.find((r) => r.id === editId);
      if (rule) setDraft(draftFromRule(rule));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, rulesQuery.data, optionsQuery.data]);

  const close = () => patch({ edit: null, project: null, company: null });
  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['field-report-request-rules'] }),
    qc.invalidateQueries({ queryKey: ['field-report-request-history'] }),
  ]);

  const save = async () => {
    if (!draft || busy) return;
    setBusy(true);
    const { error } = await db.rpc('save_field_report_request_rule', {
      _id: draft.id, _project_id: draft.project_id, _target_org_id: draft.target_org_id, _recipient_user_id: draft.recipient_user_id,
      _request_kind: draft.request_kind, _days: draft.days, _send_time: draft.send_time, _via_text: draft.via_text, _via_email: draft.via_email,
      _skip_if_submitted: draft.skip_if_submitted, _followup_time: draft.followup_time, _enabled: draft.enabled,
    });
    setBusy(false);
    if (error) { toast.error(error.message || 'Could not save the request'); return; }
    toast.success('Request saved');
    await refresh();
    close();
  };

  const remove = async () => {
    if (!draft?.id || busy) return;
    setBusy(true);
    const { error } = await db.rpc('delete_field_report_request_rule', { _id: draft.id });
    setBusy(false);
    if (error) { toast.error(error.message || 'Could not remove the request'); return; }
    toast.success('Request removed');
    await refresh();
    close();
  };

  const toggle = async (rule: RequestRule, enabled: boolean) => {
    const { error } = await db.rpc('set_field_report_request_rule_enabled', { _id: rule.id, _enabled: enabled });
    if (error) toast.error(error.message || 'Could not change the request');
    else toast.success(enabled ? 'Request turned on' : 'Request paused');
    await refresh();
  };

  const askNow = async () => {
    if (!draft || busy) return;
    setBusy(true);
    const { error } = await db.rpc('request_field_report', { _project_id: draft.project_id, _org_id: draft.target_org_id });
    setBusy(false);
    if (error) {
      const soft = /^(cooldown|already):/.test(error.message || '');
      (soft ? toast.info : toast.error)((error.message || 'Could not send the request').replace(/^(cooldown|already):/, '').trim());
    } else toast.success("Today's Field Report requested");
    await qc.invalidateQueries({ queryKey: ['field-report-request-targets'] });
  };

  const today = mountainDow();
  const jobs = [...new Map(sent.map((r) => [r.project_id, r.project_name])).entries()];
  const shown = job ? sent.filter((r) => r.project_id === job) : sent;
  const uncovered = optionsWithoutRule(options, rules);
  const editorTitle = draft?.id ? 'Edit request' : 'New request';

  const editor = draft && (
    <RequestRuleEditor draft={draft} options={options} busy={busy} onChange={setDraft} onSave={save} onCancel={close}
      onDelete={draft.id ? remove : undefined} onAskNow={draft.id ? askNow : undefined} />
  );

  const tabs: { id: Tab; label: string; count?: number | undefined }[] = [
    { id: 'sent', label: 'Requests I send', count: sent.length },
    { id: 'received', label: 'Requests I receive', count: received.length },
    { id: 'history', label: 'History' },
  ];

  return (
    <AppLayout title="Field Report requests">
      <div className="space-y-4 pb-36 lg:pb-8">
        <h1 className="hidden text-3xl lg:block">Field Report requests</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">You decide what you ask the companies you hired, when, and on which job. Each company sets up its own requests.</p>

        <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-border">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => patch({ tab: t.id, edit: null })}
              className={cn('flex shrink-0 items-center gap-2 border-b-[3px] px-3 py-2.5 text-sm font-semibold',
                tab === t.id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {t.label}
              {t.count !== undefined && <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-xs">{t.count}</span>}
            </button>
          ))}
        </div>

        {loading ? <Skeleton className="h-48 w-full rounded-2xl" /> : tab === 'sent' ? (
          <div className="flex items-start gap-5">
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {jobs.length > 1 && (
                  <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                    {[['', 'All jobs'], ...jobs].map(([id, name]) => (
                      <button key={id || 'all'} aria-pressed={job === id} onClick={() => patch({ job: id || null })}
                        className={cn('min-h-10 rounded-xl border px-3 text-sm font-semibold', job === id ? 'border-foreground bg-foreground text-background' : 'border-border bg-card hover:bg-accent')}>
                        {name}
                      </button>
                    ))}
                  </div>
                )}
                {options.length > 0 && <Button className="ml-auto shrink-0" onClick={() => patch({ edit: 'new', project: null, company: null })}><Plus />New request</Button>}
              </div>

              {!options.length && (
                <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
                  You have no hired companies on active jobs yet, so there is nobody to ask. Requests other companies make of you are under “Requests I receive”.
                </div>
              )}
              {options.length > 0 && !sent.length && (
                <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-sm">
                  <p className="font-semibold">No requests set up yet.</p>
                  <p className="mt-1 text-muted-foreground">No Field Report texts or emails are sent until you complete and turn on a request for the company and job.</p>
                </div>
              )}

              {shown.map((rule) => {
                const status = ruleStatus(rule, today, rule.asked_today_at ? mountainTime(rule.asked_today_at) : undefined);
                return (
                  <div key={rule.id} className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border bg-card p-4 shadow-sm', editId === rule.id ? 'border-2 border-primary' : 'border-border')}>
                    <button type="button" onClick={() => patch({ edit: rule.id })} aria-label={`Edit request for ${rule.target_org_name} on ${rule.project_name}`}
                      className="grid min-w-0 flex-1 basis-full grid-cols-2 items-center gap-x-4 gap-y-3 text-left sm:basis-0 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
                      <div className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-xs font-bold text-background">{initials(rule.target_org_name)}</span>
                        <span className="min-w-0">
                          <span className="block break-words text-[15px] font-bold">{rule.target_org_name}</span>
                          <span className="block break-words text-xs text-muted-foreground">to {rule.recipient_name ?? 'their lead on this job'}</span>
                        </span>
                      </div>
                      <Cell label="Job">{rule.project_name}</Cell>
                      <Cell label="Request">{kindLabel(rule.request_kind)}</Cell>
                      <Cell label="When" className="col-span-2 sm:col-span-1"><span className="font-mono text-[13px]">{formatDays(rule.days)} {formatHour(rule.send_time)}</span></Cell>
                    </button>
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:flex-none">
                      {rule.via_text && <StatusPill variant="neutral">Text</StatusPill>}
                      {rule.via_email && <StatusPill variant="neutral">Email</StatusPill>}
                      {!rule.via_text && !rule.via_email && <StatusPill variant="neutral">In app</StatusPill>}
                      {textsNotSetUp(rule) && <StatusPill variant="at_risk">Texts not set up</StatusPill>}
                      <StatusPill variant={status.variant}>{status.label}</StatusPill>
                    </div>
                    <Switch checked={rule.enabled} onCheckedChange={(v) => toggle(rule, v)} aria-label={`${rule.enabled ? 'Pause' : 'Turn on'} request for ${rule.target_org_name} on ${rule.project_name}`} />
                  </div>
                );
              })}

              {uncovered.length > 0 && sent.length > 0 && (
                <div className="rounded-2xl border border-dashed border-border bg-accent p-4 text-sm">
                  <p><span className="font-bold">Jobs without a request:</span> <span className="text-muted-foreground">no Field Report texts or emails are sent without a complete, enabled request.</span></p>
                  <ul className="mt-2 space-y-1.5">
                    {uncovered.map((o) => (
                      <li key={`${o.project_id}:${o.target_org_id}`} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="min-w-0 break-words">{o.project_name} · {o.target_org_name}</span>
                        <Button variant="outline" size="sm" className="shrink-0" onClick={() => patch({ edit: 'new', project: o.project_id, company: o.target_org_id })}>Set up</Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {isWide && draft && (
              <aside className="sticky top-4 w-[400px] shrink-0 rounded-2xl border border-border bg-card p-5 shadow-sm">
                <h2 className="mb-4 text-xl">{editorTitle}</h2>
                {editor}
              </aside>
            )}
          </div>
        ) : tab === 'received' ? (
          <div className="space-y-2.5">
            {!received.length && <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">No company has set up a request for you. Field Report texts and emails require a complete, enabled request from the company asking for your report.</div>}
            {received.map((rule) => (
              <div key={rule.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
                <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-xs font-bold text-background">{initials(rule.org_name)}</span>
                  <span className="min-w-0">
                    <span className="block break-words text-[15px] font-bold">{rule.org_name}</span>
                    <span className="block break-words text-xs text-muted-foreground">{rule.set_by_name ? `set by ${rule.set_by_name} · ` : ''}you can't change this</span>
                  </span>
                </div>
                <Cell label="Job" className="flex-1">{rule.project_name}</Cell>
                <Cell label="Request" className="flex-1">{kindLabel(rule.request_kind)}</Cell>
                <Cell label="When" className="flex-1"><span className="font-mono text-[13px]">{formatDays(rule.days)} {formatHour(rule.send_time)}</span></Cell>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill variant={!rule.enabled ? 'neutral' : rule.received_today ? 'healthy' : 'watch'}>{!rule.enabled ? 'Paused' : rule.received_today ? 'Sent today' : rule.days.includes(today) ? `Due today ${formatHour(rule.send_time)}` : formatDays(rule.days)}</StatusPill>
                  <Button asChild variant="outline" size="sm"><Link to={`/project/${rule.project_id}/daily-reports`}>Open Field Reports</Link></Button>
                </div>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">How you receive requests is your own choice in <Link to="/settings" className="font-semibold underline">Settings</Link>. A company asking you cannot turn texts on for you.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {historyQuery.isLoading && <Skeleton className="h-32 w-full rounded-2xl" />}
            {!historyQuery.isLoading && !(historyQuery.data ?? []).length && <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">Nothing has been sent yet. Scheduled requests appear here after their send time.</div>}
            {(historyQuery.data ?? []).map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
                <span className="min-w-0 break-words"><span className="font-semibold">{row.direction === 'sent' ? row.target_org_name : row.org_name}</span> · {row.project_name} — {historyText(row)}</span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">{new Date(row.sent_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Sheet open={!isWide && !!draft && tab === 'sent'} onOpenChange={(open) => { if (!open) close(); }}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader className="mb-4 text-left">
            <SheetTitle>{editorTitle}</SheetTitle>
            <SheetDescription>Who to ask, on which job, what for, when and how.</SheetDescription>
          </SheetHeader>
          {editor}
        </SheetContent>
      </Sheet>
    </AppLayout>
  );
}
