CREATE OR REPLACE FUNCTION public.field_report_reminder_targets(_day date, _audience text DEFAULT 'field_company')
RETURNS TABLE(user_id uuid, org_id uuid, project_id uuid, project_name text, kind text, report_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH reporters AS (
    SELECT DISTINCT pp.project_id, pp.organization_id AS org_id, pp.lead_pm_user_id, p.name
    FROM project_participants pp
    JOIN projects p ON p.id = pp.project_id AND p.status = 'active'
    JOIN organizations o ON o.id = pp.organization_id AND o.type IN ('TC', 'FC')
    WHERE pp.invite_status = 'ACCEPTED'
      AND EXISTS (
        SELECT 1 FROM project_contracts c
        WHERE c.project_id = pp.project_id
          AND c.from_org_id = pp.organization_id
          AND c.to_org_id IS NOT NULL
      )
  ),
  today AS (
    SELECT fr.project_id, fr.crew_org_id AS org_id,
      bool_or(fr.status <> 'draft') AS has_submitted,
      (array_agg(fr.id ORDER BY fr.updated_at DESC) FILTER (WHERE fr.status = 'draft'))[1] AS draft_id,
      (array_agg(fr.created_by ORDER BY fr.updated_at DESC) FILTER (WHERE fr.status = 'draft'))[1] AS draft_by
    FROM field_reports fr
    WHERE fr.report_date = _day
    GROUP BY fr.project_id, fr.crew_org_id
  ),
  due AS (
    SELECT r.project_id, r.org_id, r.lead_pm_user_id, r.name, t.draft_id, t.draft_by,
      CASE WHEN t.draft_id IS NOT NULL THEN 'draft' ELSE 'missing' END AS kind
    FROM reporters r
    LEFT JOIN today t ON t.project_id = r.project_id AND t.org_id = r.org_id
    WHERE COALESCE(t.has_submitted, false) = false
      AND (
        t.draft_id IS NOT NULL
        OR CASE _audience
          WHEN 'all' THEN true
          WHEN 'recent' THEN EXISTS (
            SELECT 1 FROM field_reports fr
            WHERE fr.project_id = r.project_id AND fr.crew_org_id = r.org_id
              AND fr.report_date >= _day - 14
          )
          ELSE NOT EXISTS (
            -- another working company sits below this one on the project
            SELECT 1
            FROM project_contracts c2
            JOIN project_participants pp2 ON pp2.project_id = c2.project_id
              AND pp2.organization_id = c2.from_org_id AND pp2.invite_status = 'ACCEPTED'
            JOIN organizations o2 ON o2.id = c2.from_org_id AND o2.type IN ('TC', 'FC')
            WHERE c2.project_id = r.project_id AND c2.to_org_id = r.org_id
          )
        END
      )
  )
  SELECT DISTINCT u.user_id, d.org_id, d.project_id, d.name, d.kind, d.draft_id
  FROM due d
  CROSS JOIN LATERAL (
    SELECT d.draft_by AS user_id WHERE d.kind = 'draft' AND d.draft_by IS NOT NULL
    UNION
    SELECT d.lead_pm_user_id WHERE d.kind = 'missing' AND d.lead_pm_user_id IS NOT NULL
    UNION
    SELECT r.user_id
    FROM user_org_roles r
    WHERE r.organization_id = d.org_id AND r.user_id IS NOT NULL
      AND ((d.kind = 'missing' AND d.lead_pm_user_id IS NULL) OR (d.kind = 'draft' AND d.draft_by IS NULL))
      AND (r.is_admin OR r.project_scope = 'org' OR EXISTS (
        SELECT 1 FROM project_members m
        WHERE m.project_id = d.project_id AND m.user_id = r.user_id AND m.status = 'active'
      ))
  ) u
  WHERE u.user_id IS NOT NULL;
$$;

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
      'field_report',
      CASE WHEN n = 1 THEN one_report END,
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

REVOKE ALL ON FUNCTION public.field_report_reminder_targets(date, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.send_field_report_reminders(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.field_report_reminder_targets(date, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.send_field_report_reminders(boolean) TO service_role;

DROP TRIGGER IF EXISTS trg_send_notification_email ON public.notifications;
CREATE TRIGGER trg_send_notification_email
  AFTER INSERT ON public.notifications
  FOR EACH ROW
  WHEN (NEW.type = ANY (ARRAY[
    'INVOICE_SUBMITTED'::notification_type, 'INVOICE_APPROVED'::notification_type,
    'INVOICE_REJECTED'::notification_type, 'INVOICE_PAID'::notification_type,
    'CHANGE_SUBMITTED'::notification_type, 'CHANGE_APPROVED'::notification_type,
    'CHANGE_REJECTED'::notification_type, 'WORK_ORDER_ASSIGNED'::notification_type,
    'CO_CLOSED_FOR_PRICING'::notification_type, 'FC_PRICING_SUBMITTED'::notification_type,
    'PO_SENT'::notification_type, 'PO_APPROVED'::notification_type,
    'PROJECT_INVITE'::notification_type, 'WORK_ITEM_INVITE'::notification_type,
    'JOIN_REQUEST'::notification_type, 'ESTIMATE_SUBMITTED'::notification_type,
    'ESTIMATE_APPROVED'::notification_type, 'FIELD_REPORT_REMINDER'::notification_type]))
  EXECUTE FUNCTION public.send_notification_email_trigger();