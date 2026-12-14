CREATE OR REPLACE FUNCTION public.send_fixed_work_completion_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  r record;
  today date := (now() AT TIME ZONE 'America/Denver')::date;
  target uuid;
  sent integer := 0;
BEGIN
  FOR r IN
    SELECT c.id, c.project_id, c.org_id, c.assigned_to_org_id, c.title, c.co_number, c.document_type, c.estimated_finish_date
    FROM public.change_orders c
    WHERE c.pricing_type = 'fixed'
      AND c.completed_at IS NULL
      AND c.completion_acknowledged_at IS NULL
      AND c.status NOT IN ('withdrawn', 'rejected', 'contracted')
      AND c.estimated_finish_date IS NOT NULL
      AND c.estimated_finish_date < today
      AND (
        c.work_reminder_sent_at IS NULL
        -- The finish date was moved past the last alert: start again the day after the new date.
        OR (c.work_reminder_sent_at AT TIME ZONE 'America/Denver')::date <= c.estimated_finish_date
        OR (c.work_reminder_sent_at AT TIME ZONE 'America/Denver')::date <= today - 7
      )
  LOOP
    -- The company doing the work is the lowest one on the agreement.
    SELECT o.id INTO target
    FROM public.organizations o
    WHERE o.id IN (r.org_id, r.assigned_to_org_id) AND o.type::text IN ('FC', 'TC')
    ORDER BY CASE o.type::text WHEN 'FC' THEN 0 ELSE 1 END
    LIMIT 1;
    IF target IS NULL THEN CONTINUE; END IF;

    INSERT INTO public.notifications (recipient_user_id, recipient_org_id, type, title, body, entity_type, entity_id, action_url, is_read)
    VALUES (
      NULL, target, 'CO_WORK_CHECKIN', 'Is this work finished?',
      COALESCE(NULLIF(r.title, ''), r.co_number, CASE WHEN r.document_type = 'WO' THEN 'Work order' ELSE 'Change order' END)
        || ' was estimated to finish on ' || to_char(r.estimated_finish_date, 'Mon FMDD') || '. Open it and choose Still in progress or Completed.',
      'change_order', r.id, '/project/' || r.project_id || '/change-orders/' || r.id, false
    );

    PERFORM set_config('app.skip_co_correction', 'on', true);
    UPDATE public.change_orders SET work_reminder_sent_at = now() WHERE id = r.id;
    sent := sent + 1;
  END LOOP;
  RETURN sent;
END;
$function$;

REVOKE ALL ON FUNCTION public.send_fixed_work_completion_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_fixed_work_completion_reminders() TO service_role;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'fixed-work-completion-reminders';
SELECT cron.schedule('fixed-work-completion-reminders', '0 15 * * *', $$SELECT public.send_fixed_work_completion_reminders();$$);