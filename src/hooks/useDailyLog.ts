import { omitUndefined } from "@/lib/omitUndefined";
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useDemo } from '@/contexts/DemoContext';
import {
  getDemoDailyLog,
  getDemoDailyLogManpower,
  getDemoDailyLogDelays,
  getDemoDailyLogPhotos,
  getDemoDailyLogDeliveries,
} from '@/data/demoOperationalData';
import type { DailyLog, DailyLogManpower, DailyLogDelay, DailyLogDelivery, DailyLogPhoto, WeatherData, SafetyIncident } from '@/types/dailyLog';

export function useDailyLog(projectId: string, logDate?: string) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { isDemoMode } = useDemo();
  const date = logDate || new Date().toISOString().split('T')[0];
  const key = ['daily-log', projectId, date, isDemoMode ? 'demo' : 'live'];

  // Read the day's site notes. Nothing is created just by looking at a day:
  // the record is made on the first real entry, so viewing never claims a day.
  const logQuery = useQuery({
    queryKey: key,
    queryFn: async () => {
      if (isDemoMode) {
        return getDemoDailyLog(projectId, date!) as DailyLog;
      }
      const { data: existing, error } = await supabase
        .from('daily_logs')
        .select('*')
        .eq('project_id', projectId)
        .eq('log_date', date!)
        .maybeSingle();
      if (error) throw error;
      return (existing as unknown as DailyLog) ?? null;
    },
    enabled: !!projectId && (isDemoMode || !!user),
  });

  const logId = logQuery.data?.id;

  /** Returns the day's record, creating it on the first entry. */
  const ensureLogId = async (): Promise<string> => {
    const current = qc.getQueryData<DailyLog | null>(key);
    if (current?.id) return current.id;
    const { data: created, error } = await supabase
      .from('daily_logs')
      .insert(omitUndefined({
        project_id: projectId,
        log_date: date,
        created_by: user?.id ?? '',
        weather_data: {},
        safety_incidents: [],
        notes: '',
      }))
      .select()
      .single();
    if (error) {
      // One record per job per day: someone else started it first.
      await qc.invalidateQueries({ queryKey: key });
      throw new Error('Site notes for this day were already started by someone else.');
    }
    qc.setQueryData(key, created as unknown as DailyLog);
    return (created as any).id as string;
  };

  // Manpower
  const manpowerQuery = useQuery({
    queryKey: ['daily-log-manpower', logId, isDemoMode ? 'demo' : 'live'],
    queryFn: async () => {
      if (isDemoMode) return getDemoDailyLogManpower(logId!);
      const { data } = await supabase
        .from('daily_log_manpower')
        .select('*')
        .eq('log_id', logId!)
        .order('created_at');
      return (data || []) as unknown as DailyLogManpower[];
    },
    enabled: !!logId,
  });

  // Delays
  const delaysQuery = useQuery({
    queryKey: ['daily-log-delays', logId, isDemoMode ? 'demo' : 'live'],
    queryFn: async () => {
      if (isDemoMode) return getDemoDailyLogDelays(logId!);
      const { data } = await supabase
        .from('daily_log_delays')
        .select('*')
        .eq('log_id', logId!)
        .order('created_at');
      return (data || []) as unknown as DailyLogDelay[];
    },
    enabled: !!logId,
  });

  // Photos
  const photosQuery = useQuery({
    queryKey: ['daily-log-photos', logId, isDemoMode ? 'demo' : 'live'],
    queryFn: async () => {
      if (isDemoMode) return getDemoDailyLogPhotos(logId!);
      const { data } = await supabase
        .from('daily_log_photos')
        .select('*')
        .eq('log_id', logId!)
        .order('created_at');
      return (data || []) as unknown as DailyLogPhoto[];
    },
    enabled: !!logId,
  });

  // Deliveries
  const deliveriesQuery = useQuery({
    queryKey: ['daily-log-deliveries', logId, isDemoMode ? 'demo' : 'live'],
    queryFn: async () => {
      if (isDemoMode) return getDemoDailyLogDeliveries(logId!);
      const { data } = await supabase
        .from('daily_log_deliveries')
        .select('*')
        .eq('log_id', logId!)
        .order('created_at');
      return (data || []) as unknown as DailyLogDelivery[];
    },
    enabled: !!logId,
  });

  // --- Mutations ---

  const updateLog = useMutation({
    mutationFn: async (updates: Record<string, unknown>) => {
      const id = await ensureLogId();
      const { error } = await supabase
        .from('daily_logs')
        .update({ ...updates, updated_at: new Date().toISOString() } as any)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });

  const upsertManpower = useMutation({
    mutationFn: async (entries: { id?: string | undefined; org_id?: string | null | undefined; trade: string; headcount: number }[]) => {
      const id = await ensureLogId();
      // Delete existing then re-insert
      await supabase.from('daily_log_manpower').delete().eq('log_id', id);
      if (entries.length > 0) {
        const { error } = await supabase
          .from('daily_log_manpower')
          .insert(entries.map(e => ({ log_id: id, org_id: e.org_id ?? null, trade: e.trade, headcount: e.headcount })));
        if (error) throw error;
      }
      // Update total on log
      const total = entries.reduce((sum, e) => sum + e.headcount, 0);
      await supabase.from('daily_logs').update({ manpower_total: total, updated_at: new Date().toISOString() }).eq('id', id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['daily-log-manpower'] });
      qc.invalidateQueries({ queryKey: key });
    },
  });

  const upsertDelays = useMutation({
    mutationFn: async (entries: { cause: string; hours_lost: number; notes?: string | undefined }[]) => {
      const id = await ensureLogId();
      await supabase.from('daily_log_delays').delete().eq('log_id', id);
      if (entries.length > 0) {
        const { error } = await supabase
          .from('daily_log_delays')
          .insert(entries.map(e => ({ log_id: id, cause: e.cause, hours_lost: e.hours_lost, notes: e.notes || '' })));
        if (error) throw error;
      }
      const totalHours = entries.reduce((sum, e) => sum + e.hours_lost, 0);
      await supabase.from('daily_logs').update({ delay_hours: totalHours, updated_at: new Date().toISOString() }).eq('id', id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['daily-log-delays'] });
      qc.invalidateQueries({ queryKey: key });
    },
  });

  const addPhoto = useMutation({
    mutationFn: async (photo: { storage_path: string; tag: string; caption?: string | undefined }) => {
      const id = await ensureLogId();
      const { error } = await supabase
        .from('daily_log_photos')
        .insert(omitUndefined({ log_id: id, ...photo }));
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['daily-log-photos'] }),
  });

  const deletePhoto = useMutation({
    mutationFn: async (photoId: string) => {
      const { error } = await supabase.from('daily_log_photos').delete().eq('id', photoId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['daily-log-photos'] }),
  });

  const upsertDeliveries = useMutation({
    mutationFn: async (entries: { po_id: string; status: string; notes?: string | undefined }[]) => {
      const id = await ensureLogId();
      await supabase.from('daily_log_deliveries').delete().eq('log_id', id);
      if (entries.length > 0) {
        const { error } = await supabase
          .from('daily_log_deliveries')
          .insert(entries.map(e => ({ log_id: id, po_id: e.po_id, status: e.status, notes: e.notes || '' })));
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['daily-log-deliveries'] }),
  });

  const submitLog = useMutation({
    mutationFn: async () => {
      const id = await ensureLogId();
      const { error } = await supabase
        .from('daily_logs')
        .update({ status: 'submitted', submitted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });

  return {
    log: logQuery.data,
    logLoading: logQuery.isLoading,
    logId,
    manpower: manpowerQuery.data ?? [],
    delays: delaysQuery.data ?? [],
    photos: photosQuery.data ?? [],
    deliveries: deliveriesQuery.data ?? [],
    updateLog,
    upsertManpower,
    upsertDelays,
    addPhoto,
    deletePhoto,
    upsertDeliveries,
    submitLog,
    isSubmitted: logQuery.data?.status === 'submitted',
    /** Only the person who started the day's site notes can change them. */
    canEdit: !logQuery.data || isDemoMode || logQuery.data.created_by === user?.id,
  };
}
