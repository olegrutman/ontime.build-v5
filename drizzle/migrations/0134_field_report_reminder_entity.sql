CREATE OR REPLACE FUNCTION public.send_field_report_reminders(_force boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tz text;
  _hour int;
  _aud text;
  _now timestamp;
  _day date;
  _count int;
BEGIN
  SELECT value INTO _tz FROM internal_config WHERE key = 'field_report_reminder_timezone';
  SELECT value::int INTO _hour FROM internal_config WHERE key = 'field_report_reminder_hour';
  SELECT value INTO _aud FROM internal_config WHERE key = 'field_report_reminder_audience';
  _tz := COALESCE(_tz, 'America/Denver');
  _hour := COALESCE(_hour, 16);
  _aud := COALESCE(_aud, 'field_company');
  _now := now() AT TIME ZONE _tz;
  _day := _now::date;

  -- Weekdays only, in the reminder hour of the local day.
  IF NOT _force AND (extract(hour FROM _now)::int <> _hour OR extract(isodow FROM _now) > 5) THEN
    RETURN 0;
  END IF;

  WITH t AS (
    SELECT * FROM field_report_reminder_targets(_day, _aud)
  ),
  per_user AS (
    SELECT t.user_id AS uid,
      (array_agg(t.org_id ORDER BY t.project_name))[1] AS oid,
      count(*) AS n,
      count(*) FILTER (WHERE t.kind = 'draft') AS drafts,
      (array_agg(t.project_id ORDER BY t.project_name))[1] AS one_project,
      (array_agg(t.report_id ORDER BY t.project_name))[1] AS one_report,
      (array_agg(t.project_name ORDER BY t.project_name))[1] AS one_name,
      string_agg(t.project_name, ', ' ORDER BY t.project_name) FILTER (WHERE t.kind = 'missing') AS missing_names,
      string_agg(t.project_name, ', ' ORDER BY t.project_name) FILTER (WHERE t.kind = 'draft') AS draft_names
    FROM t
    GROUP BY t.user_id
  ),
  ins AS (
    INSERT INTO notifications (recipient_org_id, recipient_user_id, type, title, body, entity_type, entity_id, action_url, event_key)
    SELECT oid, uid, 'FIELD_REPORT_REMINDER'::notification_type,
      CASE WHEN n = 1 AND drafts = 1 THEN 'Finish today''s Field Report'
           WHEN n = 1 THEN 'Field Report due today'
           ELSE 'Field Reports due today' END,
      CASE WHEN n = 1 AND drafts = 1 THEN 'Today''s Field Report for ' || one_name || ' is still a draft. Finish it and submit it for review.'
           WHEN n = 1 THEN 'No Field Report has been submitted for ' || one_name || ' today. Record today''s progress, hours, materials and blockers.'
           ELSE concat_ws(' ',
             CASE WHEN missing_names IS NOT NULL THEN 'No Field Report yet today for: ' || missing_names || '.' END,
             CASE WHEN draft_names IS NOT NULL THEN 'Still a draft: ' || draft_names || '.' END) END,
      CASE WHEN n = 1 AND one_report IS NOT NULL THEN 'field_report' ELSE 'project' END,
      CASE WHEN n = 1 AND one_report IS NOT NULL THEN one_report ELSE one_project END,
      CASE WHEN n = 1 AND one_report IS NOT NULL THEN '/project/' || one_project || '/daily-reports?report=' || one_report
           WHEN n = 1 THEN '/project/' || one_project || '/daily-reports'
           ELSE '/dashboard' END,
      'field_report_reminder:' || _day || ':' || uid
    FROM per_user
    ON CONFLICT (event_key) WHERE event_key IS NOT NULL DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO _count FROM ins;
  RETURN _count;
END;
$$;

REVOKE ALL ON FUNCTION public.send_field_report_reminders(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_field_report_reminders(boolean) TO service_role;