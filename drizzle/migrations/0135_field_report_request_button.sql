CREATE OR REPLACE FUNCTION public.field_report_request_targets(_project_id uuid)
RETURNS TABLE(org_id uuid, org_name text, state text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _tz text;
  _day date;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_see_project(_project_id) THEN
    RETURN;
  END IF;
  SELECT value INTO _tz FROM internal_config WHERE key = 'field_report_reminder_timezone';
  _tz := COALESCE(_tz, 'America/Denver');
  _day := (now() AT TIME ZONE _tz)::date;

  RETURN QUERY
  SELECT DISTINCT o.id, o.name,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM field_reports fr
        WHERE fr.project_id = _project_id AND fr.crew_org_id = o.id
          AND fr.report_date = _day AND fr.status <> 'draft'
      ) THEN 'submitted'
      WHEN EXISTS (
        SELECT 1 FROM nudge_log n
        WHERE n.entity_type = 'field_report_request' AND n.entity_id = _project_id
          AND n.sent_to_org = o.id
          AND (n.created_at AT TIME ZONE _tz)::date = _day
      ) THEN 'requested'
      ELSE 'can_request'
    END
  FROM project_contracts c
  JOIN organizations o ON o.id = c.from_org_id AND o.type IN ('TC', 'FC')
  JOIN project_participants pp ON pp.project_id = c.project_id
    AND pp.organization_id = c.from_org_id AND pp.invite_status = 'ACCEPTED'
  WHERE c.project_id = _project_id
    AND c.to_org_id IS NOT NULL
    AND c.to_org_id <> c.from_org_id
    AND public.user_in_org(auth.uid(), c.to_org_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.request_field_report(_project_id uuid, _org_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _tz text;
  _day date;
  _state text;
  _target_name text;
  _from_name text;
  _project_name text;
  _lead uuid;
  _draft_id uuid;
  _draft_by uuid;
  _count int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authorized'; END IF;

  SELECT t.state, t.org_name INTO _state, _target_name
  FROM public.field_report_request_targets(_project_id) t WHERE t.org_id = _org_id;
  IF _state IS NULL THEN
    RAISE EXCEPTION 'You can only request a Field Report from a company you hired on this project.';
  ELSIF _state = 'submitted' THEN
    RAISE EXCEPTION 'already: % already submitted today''s Field Report.', _target_name;
  ELSIF _state = 'requested' THEN
    RAISE EXCEPTION 'cooldown: Today''s Field Report was already requested from %. You can ask again tomorrow.', _target_name;
  END IF;

  SELECT value INTO _tz FROM internal_config WHERE key = 'field_report_reminder_timezone';
  _tz := COALESCE(_tz, 'America/Denver');
  _day := (now() AT TIME ZONE _tz)::date;

  SELECT p.name INTO _project_name FROM projects p WHERE p.id = _project_id;

  -- The asking company: the caller's company that hired the target here.
  SELECT o.name INTO _from_name
  FROM project_contracts c JOIN organizations o ON o.id = c.to_org_id
  WHERE c.project_id = _project_id AND c.from_org_id = _org_id
    AND public.user_in_org(_uid, c.to_org_id)
  LIMIT 1;

  SELECT pp.lead_pm_user_id INTO _lead
  FROM project_participants pp
  WHERE pp.project_id = _project_id AND pp.organization_id = _org_id AND pp.invite_status = 'ACCEPTED'
  LIMIT 1;

  SELECT fr.id, fr.created_by INTO _draft_id, _draft_by
  FROM field_reports fr
  WHERE fr.project_id = _project_id AND fr.crew_org_id = _org_id
    AND fr.report_date = _day AND fr.status = 'draft'
  ORDER BY fr.updated_at DESC LIMIT 1;

  WITH people AS (
    SELECT _draft_by AS user_id WHERE _draft_by IS NOT NULL
    UNION
    SELECT _lead WHERE _draft_by IS NULL AND _lead IS NOT NULL
    UNION
    SELECT r.user_id FROM user_org_roles r
    WHERE _draft_by IS NULL AND _lead IS NULL
      AND r.organization_id = _org_id AND r.user_id IS NOT NULL
      AND (r.is_admin OR r.project_scope = 'org' OR EXISTS (
        SELECT 1 FROM project_members m
        WHERE m.project_id = _project_id AND m.user_id = r.user_id AND m.status = 'active'))
  ),
  ins AS (
    INSERT INTO notifications (recipient_org_id, recipient_user_id, type, title, body, entity_type, entity_id, action_url, event_key)
    SELECT _org_id, p.user_id, 'FIELD_REPORT_REMINDER'::notification_type,
      COALESCE(_from_name, 'Your contractor') || ' requested today''s Field Report',
      COALESCE(_from_name, 'Your contractor') || ' asked for today''s Field Report for ' || COALESCE(_project_name, 'the project') || '. ' ||
        CASE WHEN _draft_id IS NOT NULL THEN 'Your draft is saved — finish it and submit it for review.'
             ELSE 'Record today''s progress, hours, materials and blockers.' END,
      CASE WHEN _draft_id IS NOT NULL THEN 'field_report' ELSE 'project' END,
      COALESCE(_draft_id, _project_id),
      '/project/' || _project_id || '/daily-reports' || CASE WHEN _draft_id IS NOT NULL THEN '?report=' || _draft_id ELSE '' END,
      'field_report_request:' || _day || ':' || _project_id || ':' || _org_id || ':' || p.user_id
    FROM people p
    WHERE p.user_id IS DISTINCT FROM _uid
    ON CONFLICT (event_key) WHERE event_key IS NOT NULL DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO _count FROM ins;

  IF _count = 0 THEN
    RAISE EXCEPTION 'No one at % is set up to receive this request on this project yet.', _target_name;
  END IF;

  INSERT INTO nudge_log (entity_type, entity_id, sent_by, sent_to_org)
  VALUES ('field_report_request', _project_id, _uid, _org_id);
  RETURN _count;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.field_report_request_targets(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.request_field_report(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.field_report_request_targets(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_field_report(uuid, uuid) TO authenticated, service_role;