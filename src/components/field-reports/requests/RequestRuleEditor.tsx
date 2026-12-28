import { useMemo } from 'react';
import { BellRing, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { DAY_OPTIONS, HOUR_OPTIONS, REQUEST_KINDS, formatHour, validateRuleDraft, type RequestOption, type RuleDraft } from '@/lib/fieldReportRequests';

const AUTO = 'auto';
const NONE = 'none';

function Choice({ on, onClick, children, label, className }: { on: boolean; onClick: () => void; children: React.ReactNode; label?: string | undefined; className?: string | undefined }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} onClick={onClick}
      className={cn('min-h-10 shrink-0 rounded-xl border px-3 text-sm font-semibold transition-colors',
        on ? 'border-foreground bg-foreground text-background' : 'border-border bg-card text-foreground hover:bg-accent', className)}>
      {children}
    </button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[0.7rem] font-bold uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

type Props = {
  draft: RuleDraft;
  options: RequestOption[];
  busy: boolean;
  onChange: (draft: RuleDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete?: (() => void) | undefined;
  onAskNow?: (() => void) | undefined;
};

/** Who, which job, what, when and how — for one request a company sends to a company it hired. */
export function RequestRuleEditor({ draft, options, busy, onChange, onSave, onCancel, onDelete, onAskNow }: Props) {
  const isNew = !draft.id;
  const set = (patch: Partial<RuleDraft>) => onChange({ ...draft, ...patch });
  const projects = useMemo(() => {
    const seen = new Map<string, string>();
    options.forEach((o) => seen.set(o.project_id, o.project_name));
    return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [options]);
  const companies = options.filter((o) => o.project_id === draft.project_id);
  const option = companies.find((o) => o.target_org_id === draft.target_org_id);
  const leadName = option?.people.find((p) => p.user_id === option.lead_user_id)?.name;
  const problem = validateRuleDraft(draft);
  const laterHours = HOUR_OPTIONS.filter((t) => t > draft.send_time);

  return (
    <div className="flex flex-col gap-4">
      <Field label="Which job">
        {isNew ? (
          <Select value={draft.project_id} onValueChange={(project_id) => {
            const first = options.filter((o) => o.project_id === project_id);
            set({ project_id, target_org_id: first.length === 1 ? first[0]!.target_org_id : '', recipient_user_id: null });
          }}>
            <SelectTrigger aria-label="Which job"><SelectValue placeholder="Choose a job" /></SelectTrigger>
            <SelectContent>{projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
          </Select>
        ) : <p className="break-words text-sm font-semibold">{option?.project_name ?? 'This job'}</p>}
      </Field>

      <Field label="Who · company you hired">
        {isNew ? (
          <Select value={draft.target_org_id} disabled={!draft.project_id} onValueChange={(target_org_id) => set({ target_org_id, recipient_user_id: null })}>
            <SelectTrigger aria-label="Company you hired"><SelectValue placeholder={draft.project_id ? 'Choose a company' : 'Choose a job first'} /></SelectTrigger>
            <SelectContent>{companies.map((c) => <SelectItem key={c.target_org_id} value={c.target_org_id}>{c.target_org_name}</SelectItem>)}</SelectContent>
          </Select>
        ) : <p className="break-words text-sm font-semibold">{option?.target_org_name ?? 'This company'}</p>}
      </Field>

      <Field label="Send to">
        <Select value={draft.recipient_user_id ?? AUTO} disabled={!option} onValueChange={(v) => set({ recipient_user_id: v === AUTO ? null : v })}>
          <SelectTrigger aria-label="Send to"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={AUTO}>{leadName ? `${leadName} · lead on this job` : 'Their people on this job'}</SelectItem>
            {(option?.people ?? []).map((p) => <SelectItem key={p.user_id} value={p.user_id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </Field>

      <Field label="What to ask for">
        <div className="flex flex-wrap gap-2">
          {REQUEST_KINDS.map((k) => <Choice key={k.value} on={draft.request_kind === k.value} onClick={() => set({ request_kind: k.value })}>{k.label}</Choice>)}
        </div>
      </Field>

      <Field label="When · Mountain time">
        <div className="flex flex-wrap items-center gap-1.5">
          {DAY_OPTIONS.map((d) => {
            const on = draft.days.includes(d.value);
            return <Choice key={d.value} on={on} label={d.label} className="w-10 px-0"
              onClick={() => set({ days: on ? draft.days.filter((x) => x !== d.value) : [...draft.days, d.value].sort((a, b) => a - b) })}>{d.short}</Choice>;
          })}
        </div>
        <Select value={draft.send_time} onValueChange={(send_time) => set({ send_time, followup_time: draft.followup_time && draft.followup_time <= send_time ? null : draft.followup_time })}>
          <SelectTrigger aria-label="Time" className="mt-2 w-36 font-mono"><SelectValue /></SelectTrigger>
          <SelectContent>{HOUR_OPTIONS.map((t) => <SelectItem key={t} value={t}>{formatHour(t)}</SelectItem>)}</SelectContent>
        </Select>
      </Field>

      <Field label="How">
        <div className="flex flex-wrap items-center gap-2">
          <Choice on={draft.via_text} onClick={() => set({ via_text: !draft.via_text })}>Text</Choice>
          <Choice on={draft.via_email} onClick={() => set({ via_email: !draft.via_email })}>Email</Choice>
          <span className="text-xs text-muted-foreground">Always shown in the app.</span>
        </div>
        <p className="text-xs text-muted-foreground">Texts reach only people who signed up for text alerts themselves.</p>
      </Field>

      <div className="space-y-3 rounded-xl bg-accent p-3">
        <label className="flex items-center gap-3">
          <Switch checked={draft.skip_if_submitted} onCheckedChange={(skip_if_submitted) => set({ skip_if_submitted })} aria-label="Skip if already submitted" />
          <span className="min-w-0 text-sm font-semibold">Skip if today's report is already in</span>
        </label>
        <div className="space-y-1.5">
          <p className="text-sm font-semibold">If still missing, ask again and tell me</p>
          <Select value={draft.followup_time ?? NONE} onValueChange={(v) => set({ followup_time: v === NONE ? null : v })}>
            <SelectTrigger aria-label="Ask again at" className="w-44 bg-card font-mono"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Don't ask again</SelectItem>
              {laterHours.map((t) => <SelectItem key={t} value={t}>{formatHour(t)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {problem && <p className="text-sm text-muted-foreground">{problem}</p>}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {onAskNow && <Button type="button" variant="outline" disabled={busy} onClick={onAskNow}><BellRing />Ask now</Button>}
        {onDelete && <Button type="button" variant="outline" disabled={busy} onClick={onDelete} className="text-destructive"><Trash2 />Remove</Button>}
        <div className="flex flex-1 flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>
          <Button type="button" disabled={busy || !!problem} onClick={onSave}>{busy && <Loader2 className="animate-spin" />}Save request</Button>
        </div>
      </div>
    </div>
  );
}
