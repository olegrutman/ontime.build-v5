import { useState, useCallback, useRef, useEffect } from 'react';
import { format } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Check, ClipboardList, Loader2, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useDailyLog } from '@/hooks/useDailyLog';
import { useProjectSchedule } from '@/hooks/useProjectSchedule';
import { supabase } from '@/integrations/supabase/client';
import { WeatherCard } from '@/components/daily-log/WeatherCard';
import { ManpowerCard } from '@/components/daily-log/ManpowerCard';
import { WorkPerformedCard } from '@/components/daily-log/WorkPerformedCard';
import { SafetyCard } from '@/components/daily-log/SafetyCard';
import { DelaysCard } from '@/components/daily-log/DelaysCard';
import { DeliveriesCard } from '@/components/daily-log/DeliveriesCard';
import { PhotosCard } from '@/components/daily-log/PhotosCard';
import { QuickNotesCard } from '@/components/daily-log/QuickNotesCard';
import { FieldSummaryCard } from '@/components/daily-log/FieldSummaryCard';
import { CriticalScheduleCard } from '@/components/project/CriticalScheduleCard';
import { FieldCaptureList } from '@/components/field-capture/FieldCaptureList';
import type { WeatherData, SafetyIncident } from '@/types/dailyLog';

const db = supabase as any;
const REPORT_STATUS: Record<string, string> = {
  draft: 'Draft', submitted: 'Awaiting review', crew_confirmed: 'Awaiting review', reviewed: 'Reviewed', released: 'Released',
};

function useDebounced<T>(callback: (value: T) => void, delay: number) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbackRef = useRef(callback);
  callbackRef.current = callback;
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
  return useCallback((value: T) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => callbackRef.current(value), delay);
  }, [delay]);
}

/** The day's company reports this viewer is a party to. Released updates from others show in "From the field". */
function DayCompanyReports({ projectId, date, onOpenReport }: { projectId: string; date: string; onOpenReport: (id: string) => void }) {
  const { userOrgRoles } = useAuth();
  const orgIds = userOrgRoles.map(r => r.organization_id);
  const { data: reports = [] } = useQuery({
    queryKey: ['field-reports', projectId, date, 'summary', orgIds.join(',')],
    enabled: orgIds.length > 0,
    queryFn: async () => {
      const { data, error } = await db.from('field_reports').select('id,crew_org_id,reviewer_org_id,status,report_date')
        .eq('project_id', projectId).eq('report_date', date).order('created_at');
      if (error) throw error;
      const mine = (data || []).filter((r: any) => orgIds.includes(r.crew_org_id) || orgIds.includes(r.reviewer_org_id));
      const ids = [...new Set(mine.map((r: any) => r.crew_org_id))];
      const { data: companies } = ids.length ? await db.from('organizations').select('id,name').in('id', ids) : { data: [] };
      return mine.map((r: any) => ({ ...r, company: (companies || []).find((c: any) => c.id === r.crew_org_id)?.name || 'Company' }));
    },
  });
  return (
    <section className="rounded-2xl border bg-card p-4 space-y-3" aria-label="Company reports for this day">
      <div className="flex items-center gap-2">
        <ClipboardList className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-base font-semibold">Company reports</h3>
        <span className="ml-auto text-xs text-muted-foreground">{reports.length} this day</span>
      </div>
      {reports.length ? (
        <ul className="divide-y divide-border">
          {reports.map((r: any) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1 break-words text-sm font-medium">{r.company}</span>
              <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">{REPORT_STATUS[r.status] || 'Reviewed'}</span>
              <Button variant="ghost" size="sm" onClick={() => onOpenReport(r.id)}>Open report<ArrowRight /></Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No company report for this day yet. Work, hours, photos and material needs are entered once, in each company’s Field Report.</p>
      )}
    </section>
  );
}

/**
 * Daily summary: the reports the viewer may see for one day, plus site-wide notes
 * (weather, safety, deliveries, delays, photos). Nothing from a company report is re-entered here.
 */
export function DailySummaryPanel({ projectId, onOpenReport }: { projectId: string; onOpenReport: (id: string) => void }) {
  const { toast } = useToast();
  const { userOrgRoles } = useAuth();
  const orgId = userOrgRoles[0]?.organization_id;
  const [dateOffset, setDateOffset] = useState(0);
  const logDate = new Date();
  logDate.setDate(logDate.getDate() + dateOffset);
  const dateStr = format(logDate, 'yyyy-MM-dd');

  const {
    log, logLoading, manpower, delays, photos, deliveries,
    updateLog, upsertManpower, upsertDelays, addPhoto, deletePhoto, upsertDeliveries, submitLog,
    isSubmitted, canEdit,
  } = useDailyLog(projectId, dateStr);
  const { items: scheduleItems, updateItem: updateScheduleItem } = useProjectSchedule(projectId);
  const locked = isSubmitted || !canEdit;
  const onError = (e: unknown) => toast({ title: 'Could not save', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });

  const { data: projectTrades = [] } = useQuery({
    queryKey: ['project-trades', projectId],
    queryFn: async () => {
      const { data } = await supabase.from('project_team').select('org_id, trade, role').eq('project_id', projectId).not('trade', 'is', null);
      return (data || []).map(t => ({ org_id: t.org_id, trade: t.trade || t.role || 'General' }));
    },
    enabled: !!projectId && manpower.length > 0,
  });

  const saveWeather = useDebounced<WeatherData>((weather) => updateLog.mutate({ weather_data: weather as any }, { onError }), 500);
  const saveManpower = useDebounced<{ org_id?: string | null | undefined; trade: string; headcount: number }[]>((entries) => upsertManpower.mutate(entries, { onError }), 500);
  const saveDelays = useDebounced<{ cause: string; hours_lost: number; notes?: string | undefined }[]>((entries) => upsertDelays.mutate(entries, { onError }), 500);
  const saveNotes = useDebounced<string>((notes) => updateLog.mutate({ notes }, { onError }), 800);

  if (logLoading) {
    return <div className="flex items-center justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4" key={dateStr}>
      <div className="flex items-center justify-between gap-2 rounded-2xl border bg-card p-3">
        <button aria-label="Previous day" onClick={() => setDateOffset(d => d - 1)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 flex-wrap items-center justify-center gap-2 text-center">
          <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="text-sm font-semibold">{format(logDate, 'EEEE, MMM d, yyyy')}</span>
          {isSubmitted && <span className="rounded-full bg-command px-2.5 py-1 text-[11px] font-semibold text-command-foreground">Final</span>}
        </div>
        <button aria-label="Next day" onClick={() => setDateOffset(d => d + 1)} disabled={dateOffset >= 0} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-accent disabled:opacity-30">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <DayCompanyReports projectId={projectId} date={dateStr} onOpenReport={onOpenReport} />
      <FieldSummaryCard projectId={projectId} date={dateStr} />

      <div className="pt-2">
        <p className="text-[0.7rem] font-semibold uppercase tracking-wide text-muted-foreground">Site notes for the whole job</p>
        <p className="mt-1 text-xs text-muted-foreground">Weather, safety, deliveries and general notes. Company work and hours stay in the reports above — nothing is entered twice.</p>
      </div>

      {!canEdit && (
        <p className="flex items-start gap-2 rounded-2xl border bg-muted/50 p-3 text-sm text-muted-foreground">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Site notes for this day were recorded by another team member. You can read them here.</span>
        </p>
      )}

      <CriticalScheduleCard projectId={projectId} onNavigate={(tab) => { window.location.pathname = window.location.pathname.replace(/\/[^/]*$/, '/') + tab; }} />

      <WeatherCard weather={(log?.weather_data as WeatherData) || {}} onChange={saveWeather} disabled={locked} />

      {/* People on site is now taken from company reports; earlier entries stay readable. */}
      {manpower.length > 0 && (
        <ManpowerCard
          entries={manpower.map(m => ({ org_id: m.org_id, trade: m.trade, headcount: m.headcount }))}
          projectTrades={projectTrades}
          onChange={saveManpower}
          disabled
        />
      )}

      <WorkPerformedCard scheduleItems={scheduleItems} onProgressChange={(itemId, progress) => updateScheduleItem.mutate({ id: itemId, progress })} disabled={locked} />

      <SafetyCard incidents={(log?.safety_incidents as SafetyIncident[]) || []} onChange={(incidents) => updateLog.mutate({ safety_incidents: incidents as any }, { onError })} disabled={locked} />

      <DeliveriesCard deliveries={deliveries.map(d => ({ po_id: d.po_id || '', status: d.status, notes: d.notes }))} onChange={(entries) => upsertDeliveries.mutate(entries, { onError })} disabled={locked} />

      <DelaysCard delays={delays.map(d => ({ cause: d.cause, hours_lost: Number(d.hours_lost) }))} onChange={saveDelays} disabled={locked} />

      <PhotosCard photos={photos} onAdd={(p) => addPhoto.mutate(p, { onError })} onDelete={(id) => deletePhoto.mutate(id, { onError })} disabled={locked} />

      <QuickNotesCard notes={log?.notes || ''} onChange={saveNotes} disabled={locked} />

      {orgId && <FieldCaptureList projectId={projectId} organizationId={orgId} date={dateStr} />}

      {!isSubmitted && canEdit && log && (
        <Button
          onClick={() => submitLog.mutate(undefined, { onSuccess: () => toast({ title: 'Site notes marked final' }), onError })}
          disabled={submitLog.isPending}
          className="h-12 w-full rounded-xl text-base font-semibold"
          size="lg"
        >
          {submitLog.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
          Mark site notes final
        </Button>
      )}
    </div>
  );
}
