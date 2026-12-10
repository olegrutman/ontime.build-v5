ALTER TABLE public.notifications ADD COLUMN delivery_channels text[];
COMMENT ON COLUMN public.notifications.delivery_channels IS 'When set, limits outside delivery to the listed channels (email, sms); null keeps the recipient''s own preferences only.';

CREATE TABLE public.field_report_request_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  target_org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  recipient_user_id uuid,
  request_kind text NOT NULL DEFAULT 'daily_report',
  days smallint[] NOT NULL DEFAULT '{1,2,3,4,5}',
  send_time time NOT NULL DEFAULT '15:00',
  via_text boolean NOT NULL DEFAULT true,
  via_email boolean NOT NULL DEFAULT true,
  skip_if_submitted boolean NOT NULL DEFAULT true,
  followup_time time,
  enabled boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT field_report_request_rules_unique UNIQUE (org_id, project_id, target_org_id, request_kind)
);
CREATE INDEX field_report_request_rules_project_idx ON public.field_report_request_rules (project_id);
CREATE INDEX field_report_request_rules_target_idx ON public.field_report_request_rules (target_org_id);
GRANT SELECT ON public.field_report_request_rules TO authenticated;
GRANT ALL ON public.field_report_request_rules TO service_role;
ALTER TABLE public.field_report_request_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Both companies can view their request rules" ON public.field_report_request_rules
  FOR SELECT TO authenticated
  USING (
    org_id IN (SELECT organization_id FROM public.user_org_roles WHERE user_id = (SELECT auth.uid()))
    OR target_org_id IN (SELECT organization_id FROM public.user_org_roles WHERE user_id = (SELECT auth.uid()))
  );

CREATE TABLE public.field_report_request_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid NOT NULL REFERENCES public.field_report_request_rules(id) ON DELETE CASCADE,
  local_day date NOT NULL,
  step text NOT NULL,
  outcome text NOT NULL,
  recipients int NOT NULL DEFAULT 0,
  sent_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT field_report_request_log_once UNIQUE (rule_id, local_day, step)
);
GRANT ALL ON public.field_report_request_log TO service_role;
ALTER TABLE public.field_report_request_log ENABLE ROW LEVEL SECURITY;

-- Who receives a request at a hired company: the chosen person, else today's draft author, else the lead, else its people on the job.
CREATE OR REPLACE FUNCTION public.field_report_request_people(_project_id uuid, _org_id uuid, _recipient uuid, _day date)
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH chosen AS (
    SELECT _recipient AS user_id WHERE _recipient IS NOT NULL
      AND EXISTS (SELECT 1 FROM user_org_roles r WHERE r.user_id = _recipient AND r.organization_id = _org_id)
  ),
  d AS (
    SELECT x.created_by AS user_id FROM (
      SELECT fr.created_by FROM field_reports fr
      WHERE fr.project_id = _project_id AND fr.crew_org_id = _org_id AND fr.report_date = _day AND fr.status = 'draft'
      ORDER BY fr.updated_at DESC LIMIT 1) x
    WHERE x.created_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM chosen)
  ),
  lead AS (
    SELECT pp.lead_pm_user_id AS user_id FROM project_participants pp
    WHERE pp.project_id = _project_id AND pp.organization_id = _org_id AND pp.invite_status = 'ACCEPTED'
      AND pp.lead_pm_user_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM chosen) AND NOT EXISTS (SELECT 1 FROM d)
    LIMIT 1
  )
  SELECT user_id FROM chosen
  UNION SELECT user_id FROM d
  UNION SELECT user_id FROM lead
  UNION SELECT r.user_id FROM user_org_roles r
  WHERE NOT EXISTS (SELECT 1 FROM chosen) AND NOT EXISTS (SELECT 1 FROM d) AND NOT EXISTS (SELECT 1 FROM lead)
    AND r.organization_id = _org_id AND r.user_id IS NOT NULL
    AND (r.is_admin OR r.project_scope = 'org' OR EXISTS (
      SELECT 1 FROM project_members m WHERE m.project_id = _project_id AND m.user_id = r.user_id AND m.status = 'active'));
$$;
REVOKE EXECUTE ON FUNCTION public.field_report_request_people(uuid, uuid, uuid, date) FROM public, anon, authenticated;

-- Companies and jobs the caller's company can set a request for.
CREATE OR REPLACE FUNCTION public.field_report_request_options()
RETURNS TABLE(project_id uuid, project_name text, org_id uuid, target_org_id uuid, target_org_name text, lead_user_id uuid, people jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT DISTINCT ON (p.id, o.id) p.id, p.name, c.to_org_id, o.id, o.name, pp.lead_pm_user_id,
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object('user_id', r.user_id, 'name',
        COALESCE(NULLIF(pr.full_name, ''), NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''), 'Team member')))
      FROM user_org_roles r LEFT JOIN profiles pr ON pr.user_id = r.user_id
      WHERE r.organization_id = o.id AND r.user_id IS NOT NULL
        AND (r.is_admin OR r.project_scope = 'org' OR EXISTS (
          SELECT 1 FROM project_members m WHERE m.project_id = p.id AND m.user_id = r.user_id AND m.status = 'active'))
    ), '[]'::jsonb)
  FROM project_contracts c
  JOIN projects p ON p.id = c.project_id AND p.status = 'active'
  JOIN organizations o ON o.id = c.from_org_id AND o.type IN ('TC', 'FC')
  JOIN project_participants pp ON pp.project_id = c.project_id AND pp.organization_id = c.from_org_id AND pp.invite_status = 'ACCEPTED'
  WHERE auth.uid() IS NOT NULL
    AND c.to_org_id IS NOT NULL AND c.to_org_id <> c.from_org_id
    AND public.user_in_org(auth.uid(), c.to_org_id)
    AND public.can_see_project(p.id)
  ORDER BY p.id, o.id;
$$;
REVOKE EXECUTE ON FUNCTION public.field_report_request_options() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.field_report_request_options() TO authenticated;

CREATE OR REPLACE FUNCTION public.list_field_report_request_rules()
RETURNS TABLE(id uuid, direction text, org_id uuid, org_name text, project_id uuid, project_name text,
  target_org_id uuid, target_org_name text, recipient_user_id uuid, recipient_name text, request_kind text,
  days smallint[], send_time text, via_text boolean, via_email boolean, skip_if_submitted boolean,
  followup_time text, enabled boolean, set_by_name text, texts_ready boolean, received_today boolean, asked_today_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH me AS (SELECT organization_id FROM user_org_roles WHERE user_id = auth.uid()),
  day AS (SELECT (now() AT TIME ZONE COALESCE((SELECT value FROM internal_config WHERE key = 'field_report_reminder_timezone'), 'America/Denver'))::date AS d)
  SELECT r.id,
    CASE WHEN r.org_id IN (SELECT organization_id FROM me) THEN 'sent' ELSE 'received' END,
    r.org_id, ao.name, r.project_id, p.name, r.target_org_id, tg.name, r.recipient_user_id,
    (SELECT COALESCE(NULLIF(pr.full_name, ''), NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''), 'Team member')
       FROM profiles pr WHERE pr.user_id = r.recipient_user_id),
    r.request_kind, r.days, left(r.send_time::text, 5), r.via_text, r.via_email, r.skip_if_submitted,
    left(r.followup_time::text, 5), r.enabled,
    (SELECT COALESCE(NULLIF(pr.full_name, ''), NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''))
       FROM profiles pr WHERE pr.user_id = COALESCE(r.updated_by, r.created_by)),
    EXISTS (
      SELECT 1 FROM public.field_report_request_people(r.project_id, r.target_org_id, r.recipient_user_id, day.d) u(user_id)
      JOIN profiles pr ON pr.user_id = u.user_id
      LEFT JOIN user_settings us ON us.user_id = u.user_id
      WHERE COALESCE(us.notify_sms, true)
        AND length(regexp_replace(COALESCE(pr.phone, ''), '\D', '', 'g')) >= 10
        AND EXISTS (SELECT 1 FROM sms_consents sc
          WHERE right(regexp_replace(sc.phone, '\D', '', 'g'), 10) = right(regexp_replace(pr.phone, '\D', '', 'g'), 10))
    ),
    EXISTS (SELECT 1 FROM field_reports fr WHERE fr.project_id = r.project_id AND fr.crew_org_id = r.target_org_id
      AND fr.report_date = day.d AND fr.status <> 'draft'),
    (SELECT max(l.sent_at) FROM field_report_request_log l WHERE l.rule_id = r.id AND l.local_day = day.d AND l.outcome = 'sent')
  FROM field_report_request_rules r
  JOIN organizations ao ON ao.id = r.org_id
  JOIN organizations tg ON tg.id = r.target_org_id
  JOIN projects p ON p.id = r.project_id
  CROSS JOIN day
  WHERE r.org_id IN (SELECT organization_id FROM me) OR r.target_org_id IN (SELECT organization_id FROM me)
  ORDER BY p.name, tg.name;
$$;
REVOKE EXECUTE ON FUNCTION public.list_field_report_request_rules() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.list_field_report_request_rules() TO authenticated;

CREATE OR REPLACE FUNCTION public.list_field_report_request_history()
RETURNS TABLE(id uuid, direction text, sent_at timestamptz, step text, outcome text, recipients int,
  project_name text, org_name text, target_org_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH me AS (SELECT organization_id FROM user_org_roles WHERE user_id = auth.uid())
  SELECT l.id, CASE WHEN r.org_id IN (SELECT organization_id FROM me) THEN 'sent' ELSE 'received' END,
    l.sent_at, l.step, l.outcome, l.recipients, p.name, ao.name, tg.name
  FROM field_report_request_log l
  JOIN field_report_request_rules r ON r.id = l.rule_id
  JOIN organizations ao ON ao.id = r.org_id
  JOIN organizations tg ON tg.id = r.target_org_id
  JOIN projects p ON p.id = r.project_id
  WHERE r.org_id IN (SELECT organization_id FROM me) OR r.target_org_id IN (SELECT organization_id FROM me)
  ORDER BY l.sent_at DESC LIMIT 100;
$$;
REVOKE EXECUTE ON FUNCTION public.list_field_report_request_history() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.list_field_report_request_history() TO authenticated;

CREATE OR REPLACE FUNCTION public.save_field_report_request_rule(
  _id uuid, _project_id uuid, _target_org_id uuid, _recipient_user_id uuid, _request_kind text,
  _days smallint[], _send_time time, _via_text boolean, _via_email boolean, _skip_if_submitted boolean,
  _followup_time time, _enabled boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _uid uuid := auth.uid();
  _org uuid;
  _step int;
  _out uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authorized'; END IF;

  SELECT c.to_org_id INTO _org
  FROM project_contracts c
  JOIN organizations o ON o.id = c.from_org_id AND o.type IN ('TC', 'FC')
  JOIN project_participants pp ON pp.project_id = c.project_id AND pp.organization_id = c.from_org_id AND pp.invite_status = 'ACCEPTED'
  WHERE c.project_id = _project_id AND c.from_org_id = _target_org_id
    AND c.to_org_id IS NOT NULL AND c.to_org_id <> c.from_org_id
    AND public.user_in_org(_uid, c.to_org_id)
  LIMIT 1;
  IF _org IS NULL OR NOT public.can_see_project(_project_id) THEN
    RAISE EXCEPTION 'You can only set up requests for a company you hired on this project.';
  END IF;

  IF COALESCE(_request_kind, '') <> 'daily_report' THEN RAISE EXCEPTION 'Choose what to ask for.'; END IF;
  IF _days IS NULL OR cardinality(_days) = 0 OR EXISTS (SELECT 1 FROM unnest(_days) d WHERE d IS NULL OR d < 1 OR d > 7) THEN
    RAISE EXCEPTION 'Choose at least one day.';
  END IF;
  IF _send_time IS NULL THEN RAISE EXCEPTION 'Choose a time.'; END IF;
  _step := COALESCE((SELECT value::int FROM internal_config WHERE key = 'field_report_request_minute_step'), 60);
  IF extract(second FROM _send_time) <> 0 OR extract(minute FROM _send_time)::int % _step <> 0
     OR (_followup_time IS NOT NULL AND (extract(second FROM _followup_time) <> 0 OR extract(minute FROM _followup_time)::int % _step <> 0)) THEN
    RAISE EXCEPTION 'Times must be on the %.', CASE WHEN _step = 60 THEN 'hour' ELSE _step || '-minute mark' END;
  END IF;
  IF _followup_time IS NOT NULL AND _followup_time <= _send_time THEN
    RAISE EXCEPTION 'The second request must be later than the first.';
  END IF;
  IF _recipient_user_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM user_org_roles r WHERE r.user_id = _recipient_user_id AND r.organization_id = _target_org_id) THEN
    RAISE EXCEPTION 'That person is not part of the company you are asking.';
  END IF;

  IF _id IS NULL THEN
    IF EXISTS (SELECT 1 FROM field_report_request_rules r WHERE r.org_id = _org AND r.project_id = _project_id
      AND r.target_org_id = _target_org_id AND r.request_kind = _request_kind) THEN
      RAISE EXCEPTION 'A request for this company on this job already exists. Edit that one instead.';
    END IF;
    INSERT INTO field_report_request_rules (org_id, project_id, target_org_id, recipient_user_id, request_kind, days, send_time,
      via_text, via_email, skip_if_submitted, followup_time, enabled, created_by, updated_by)
    VALUES (_org, _project_id, _target_org_id, _recipient_user_id, _request_kind,
      (SELECT array_agg(DISTINCT d ORDER BY d) FROM unnest(_days) d), _send_time,
      COALESCE(_via_text, true), COALESCE(_via_email, true), COALESCE(_skip_if_submitted, true), _followup_time, COALESCE(_enabled, true), _uid, _uid)
    RETURNING id INTO _out;
  ELSE
    UPDATE field_report_request_rules r SET
      recipient_user_id = _recipient_user_id,
      days = (SELECT array_agg(DISTINCT d ORDER BY d) FROM unnest(_days) d),
      send_time = _send_time, via_text = COALESCE(_via_text, true), via_email = COALESCE(_via_email, true),
      skip_if_submitted = COALESCE(_skip_if_submitted, true), followup_time = _followup_time,
      enabled = COALESCE(_enabled, true), updated_by = _uid, updated_at = now()
    WHERE r.id = _id AND r.org_id = _org AND r.project_id = _project_id AND r.target_org_id = _target_org_id
    RETURNING r.id INTO _out;
    IF _out IS NULL THEN RAISE EXCEPTION 'This request could not be found.'; END IF;
  END IF;
  RETURN _out;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.save_field_report_request_rule(uuid, uuid, uuid, uuid, text, smallint[], time, boolean, boolean, boolean, time, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_field_report_request_rule(uuid, uuid, uuid, uuid, text, smallint[], time, boolean, boolean, boolean, time, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_field_report_request_rule_enabled(_id uuid, _enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE field_report_request_rules r SET enabled = COALESCE(_enabled, true), updated_by = auth.uid(), updated_at = now()
  WHERE r.id = _id AND auth.uid() IS NOT NULL AND public.user_in_org(auth.uid(), r.org_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the company that set up this request can change it.'; END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_field_report_request_rule_enabled(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_field_report_request_rule_enabled(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_field_report_request_rule(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  DELETE FROM field_report_request_rules r
  WHERE r.id = _id AND auth.uid() IS NOT NULL AND public.user_in_org(auth.uid(), r.org_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the company that set up this request can remove it.'; END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.delete_field_report_request_rule(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_field_report_request_rule(uuid) TO authenticated;

-- Hourly dispatcher: sends each due request once per local day, then the optional second request.
CREATE OR REPLACE FUNCTION public.send_field_report_request_rules(_at timestamptz DEFAULT now())
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _tz text;
  _local timestamp;
  _day date;
  _dow int;
  r record;
  _submitted boolean;
  _draft uuid;
  _channels text[];
  _n int;
  _total int := 0;
  _owner uuid;
BEGIN
  _tz := COALESCE((SELECT value FROM internal_config WHERE key = 'field_report_reminder_timezone'), 'America/Denver');
  _local := _at AT TIME ZONE _tz;
  _day := _local::date;
  _dow := extract(isodow FROM _local)::int;

  FOR r IN
    SELECT x.*, p.name AS project_name, ao.name AS from_name, tg.name AS target_name
    FROM field_report_request_rules x
    JOIN projects p ON p.id = x.project_id AND p.status = 'active'
    JOIN organizations ao ON ao.id = x.org_id
    JOIN organizations tg ON tg.id = x.target_org_id
    WHERE x.enabled AND _dow = ANY (x.days)
      AND EXISTS (SELECT 1 FROM project_contracts c WHERE c.project_id = x.project_id
        AND c.from_org_id = x.target_org_id AND c.to_org_id = x.org_id)
      AND EXISTS (SELECT 1 FROM project_participants pp WHERE pp.project_id = x.project_id
        AND pp.organization_id = x.target_org_id AND pp.invite_status = 'ACCEPTED')
  LOOP
    _submitted := EXISTS (SELECT 1 FROM field_reports fr WHERE fr.project_id = r.project_id
      AND fr.crew_org_id = r.target_org_id AND fr.report_date = _day AND fr.status <> 'draft');
    SELECT fr.id INTO _draft FROM field_reports fr WHERE fr.project_id = r.project_id
      AND fr.crew_org_id = r.target_org_id AND fr.report_date = _day AND fr.status = 'draft'
      ORDER BY fr.updated_at DESC LIMIT 1;
    _channels := ARRAY[]::text[]
      || CASE WHEN r.via_email THEN ARRAY['email'] ELSE ARRAY[]::text[] END
      || CASE WHEN r.via_text THEN ARRAY['sms'] ELSE ARRAY[]::text[] END;

    -- First request
    IF _local >= _day + r.send_time AND _local < _day + r.send_time + interval '2 hours'
       AND NOT EXISTS (SELECT 1 FROM field_report_request_log l WHERE l.rule_id = r.id AND l.local_day = _day AND l.step = 'ask') THEN
      IF _submitted AND r.skip_if_submitted THEN
        INSERT INTO field_report_request_log (rule_id, local_day, step, outcome) VALUES (r.id, _day, 'ask', 'skipped_submitted')
        ON CONFLICT DO NOTHING;
      ELSE
        WITH ins AS (
          INSERT INTO notifications (recipient_org_id, recipient_user_id, type, title, body, entity_type, entity_id, action_url, event_key, delivery_channels)
          SELECT r.target_org_id, u.user_id, 'FIELD_REPORT_REMINDER'::notification_type,
            r.from_name || ' requested today''s Field Report',
            r.from_name || ' asked for today''s Field Report for ' || r.project_name || '. ' ||
              CASE WHEN _draft IS NOT NULL THEN 'Your draft is saved — finish it and submit it for review.'
                   ELSE 'Record today''s progress, hours, materials and blockers.' END,
            CASE WHEN _draft IS NOT NULL THEN 'field_report' ELSE 'project' END,
            COALESCE(_draft, r.project_id),
            '/project/' || r.project_id || '/daily-reports' || CASE WHEN _draft IS NOT NULL THEN '?report=' || _draft ELSE '' END,
            'field_report_rule:' || _day || ':' || r.id || ':ask:' || u.user_id,
            _channels
          FROM public.field_report_request_people(r.project_id, r.target_org_id, r.recipient_user_id, _day) u(user_id)
          ON CONFLICT (event_key) WHERE event_key IS NOT NULL DO NOTHING
          RETURNING 1)
        SELECT count(*) INTO _n FROM ins;
        INSERT INTO field_report_request_log (rule_id, local_day, step, outcome, recipients)
        VALUES (r.id, _day, 'ask', CASE WHEN _n > 0 THEN 'sent' ELSE 'no_recipients' END, _n)
        ON CONFLICT DO NOTHING;
        IF _n > 0 THEN
          INSERT INTO nudge_log (entity_type, entity_id, sent_by, sent_to_org)
          VALUES ('field_report_request', r.project_id, COALESCE(r.updated_by, r.created_by), r.target_org_id);
        END IF;
        _total := _total + _n;
      END IF;
    END IF;

    -- Second request, plus a heads-up to whoever set the request up
    IF r.followup_time IS NOT NULL
       AND _local >= _day + r.followup_time AND _local < _day + r.followup_time + interval '2 hours'
       AND NOT EXISTS (SELECT 1 FROM field_report_request_log l WHERE l.rule_id = r.id AND l.local_day = _day AND l.step = 'followup') THEN
      IF _submitted THEN
        INSERT INTO field_report_request_log (rule_id, local_day, step, outcome) VALUES (r.id, _day, 'followup', 'skipped_submitted')
        ON CONFLICT DO NOTHING;
      ELSE
        WITH ins AS (
          INSERT INTO notifications (recipient_org_id, recipient_user_id, type, title, body, entity_type, entity_id, action_url, event_key, delivery_channels)
          SELECT r.target_org_id, u.user_id, 'FIELD_REPORT_REMINDER'::notification_type,
            'Reminder: ' || r.from_name || ' is waiting for today''s Field Report',
            r.from_name || ' has not received today''s Field Report for ' || r.project_name || ' yet. ' ||
              CASE WHEN _draft IS NOT NULL THEN 'Your draft is saved — finish it and submit it for review.'
                   ELSE 'Record today''s progress, hours, materials and blockers.' END,
            CASE WHEN _draft IS NOT NULL THEN 'field_report' ELSE 'project' END,
            COALESCE(_draft, r.project_id),
            '/project/' || r.project_id || '/daily-reports' || CASE WHEN _draft IS NOT NULL THEN '?report=' || _draft ELSE '' END,
            'field_report_rule:' || _day || ':' || r.id || ':followup:' || u.user_id,
            _channels
          FROM public.field_report_request_people(r.project_id, r.target_org_id, r.recipient_user_id, _day) u(user_id)
          ON CONFLICT (event_key) WHERE event_key IS NOT NULL DO NOTHING
          RETURNING 1)
        SELECT count(*) INTO _n FROM ins;

        _owner := COALESCE(r.updated_by, r.created_by);
        IF NOT public.user_in_org(_owner, r.org_id) THEN _owner := NULL; END IF;
        INSERT INTO notifications (recipient_org_id, recipient_user_id, type, title, body, entity_type, entity_id, action_url, event_key)
        VALUES (r.org_id, _owner, 'FIELD_REPORT_REMINDER'::notification_type,
          'No Field Report from ' || r.target_name || ' yet',
          r.target_name || ' has not submitted today''s Field Report for ' || r.project_name || '. They were asked again just now.',
          'project', r.project_id, '/project/' || r.project_id || '/daily-reports',
          'field_report_rule:' || _day || ':' || r.id || ':missed')
        ON CONFLICT (event_key) WHERE event_key IS NOT NULL DO NOTHING;

        INSERT INTO field_report_request_log (rule_id, local_day, step, outcome, recipients)
        VALUES (r.id, _day, 'followup', CASE WHEN _n > 0 THEN 'sent' ELSE 'no_recipients' END, _n)
        ON CONFLICT DO NOTHING;
        _total := _total + _n;
      END IF;
    END IF;
  END LOOP;
  RETURN _total;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.send_field_report_request_rules(timestamptz) FROM public, anon, authenticated;

-- The standard reminder steps aside on days when the hiring company has its own request set up.
CREATE OR REPLACE FUNCTION public.field_report_reminder_targets(_day date, _audience text DEFAULT 'field_company'::text)
 RETURNS TABLE(user_id uuid, org_id uuid, project_id uuid, project_name text, kind text, report_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      AND NOT EXISTS (
        SELECT 1 FROM field_report_request_rules fr
        WHERE fr.project_id = pp.project_id AND fr.target_org_id = pp.organization_id
          AND fr.enabled AND extract(isodow FROM _day)::int = ANY (fr.days)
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
$function$;

SELECT cron.schedule('field-report-request-rules', '2 * * * *', $$SELECT public.send_field_report_request_rules();$$);