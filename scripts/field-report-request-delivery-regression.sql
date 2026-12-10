-- Run with psql -v ON_ERROR_STOP=1 -f scripts/field-report-request-delivery-regression.sql.
-- All fixture changes and queued notification work roll back; no outside message is sent.
BEGIN;
DO $$
DECLARE
  project uuid := '766989ad-4051-4547-bb47-4ed865ef6e9a';
  sub_user uuid := '6c1b9e1e-b4b7-464e-92f2-6dbf9818f105';
  crew_user uuid := 'eaf9eff1-b543-4359-bdf8-7aed80d4ba9a';
  crew_org uuid := 'a59cd1fd-8527-41a6-a21d-30d0f9fa11ad';
  day date := (now() AT TIME ZONE 'America/Denver')::date;
  rule uuid;
  alert public.notifications;
  channels text[];
  notification uuid;
BEGIN
  DELETE FROM public.field_report_request_rules WHERE project_id = project AND target_org_id = crew_org;
  alert := jsonb_populate_record(NULL::public.notifications, jsonb_build_object(
    'id', gen_random_uuid(), 'type', 'FIELD_REPORT_REMINDER',
    'recipient_org_id', crew_org, 'recipient_user_id', crew_user,
    'title', 'Delivery regression', 'entity_type', 'project', 'entity_id', project,
    'action_url', '/project/' || project || '/daily-reports',
    'event_key', 'field_report_request:' || day || ':' || project || ':' || crew_org || ':' || crew_user || ':qa:' || gen_random_uuid()));

  IF public.field_report_request_channels(alert) <> ARRAY[]::text[] THEN
    RAISE EXCEPTION 'Missing request setup allowed an email or text';
  END IF;
  IF public.send_field_report_reminders(true) <> 0 THEN
    RAISE EXCEPTION 'Legacy forced default reminder sent without setup';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', sub_user)::text, true);
  rule := public.save_field_report_request_rule(NULL, project, crew_org, crew_user,
    'daily_report', '{1,2,3,4,5,6,7}', '15:00', true, false, true, '17:00', true);
  IF public.field_report_request_channels(alert) <> ARRAY['sms']::text[] THEN
    RAISE EXCEPTION 'Complete enabled text-only request did not preserve chosen channels';
  END IF;

  INSERT INTO public.notifications (id, type, recipient_org_id, recipient_user_id, title,
    entity_type, entity_id, action_url, event_key)
  VALUES (alert.id, alert.type, alert.recipient_org_id, alert.recipient_user_id, alert.title,
    alert.entity_type, alert.entity_id, alert.action_url, alert.event_key)
  RETURNING id, delivery_channels INTO notification, channels;
  IF channels <> ARRAY['sms']::text[] OR public.field_report_notification_channels(notification) <> ARRAY['sms']::text[] THEN
    RAISE EXCEPTION 'Manual request bypassed configured text-only delivery';
  END IF;

  UPDATE public.field_report_request_rules SET enabled = false WHERE id = rule;
  IF public.field_report_request_channels(alert) <> ARRAY[]::text[]
    OR public.field_report_notification_channels(notification) <> ARRAY[]::text[] THEN
    RAISE EXCEPTION 'Paused setup allowed a pending text or email';
  END IF;
  UPDATE public.field_report_request_rules SET enabled = true, days = '{}' WHERE id = rule;
  IF public.field_report_request_channels(alert) <> ARRAY[]::text[] THEN
    RAISE EXCEPTION 'Incomplete setup with no days allowed outside delivery';
  END IF;
  UPDATE public.field_report_request_rules SET days = '{1,2,3,4,5,6,7}' WHERE id = rule;

  alert.event_key := 'field_report_rule:' || day || ':' || rule || ':followup:' || crew_user;
  IF public.field_report_request_channels(alert) <> ARRAY['sms']::text[] THEN
    RAISE EXCEPTION 'Configured follow-up lost its channel';
  END IF;
  alert.event_key := 'field_report_reminder:' || day || ':' || crew_user;
  IF public.field_report_request_channels(alert) <> ARRAY[]::text[] THEN
    RAISE EXCEPTION 'Old default reminder still allowed outside delivery';
  END IF;
  alert.event_key := 'field_report_rule:' || day || ':' || rule || ':ask:' || crew_user;
  UPDATE public.field_report_request_rules SET via_text = false, via_email = false WHERE id = rule;
  IF public.field_report_request_channels(alert) <> ARRAY[]::text[] THEN
    RAISE EXCEPTION 'Request with neither outside channel enabled allowed delivery';
  END IF;
  UPDATE public.field_report_request_rules SET via_email = true WHERE id = rule;
  IF public.field_report_request_channels(alert) <> ARRAY['email']::text[] THEN
    RAISE EXCEPTION 'Complete email-only request did not preserve email delivery';
  END IF;
  -- Persisted text-only alerts must not widen to email after a rule edit.
  IF public.field_report_notification_channels(notification) <> ARRAY[]::text[] THEN
    RAISE EXCEPTION 'Pending text-only notification widened to email';
  END IF;
  DELETE FROM public.field_report_request_rules WHERE id = rule;
  IF public.field_report_request_channels(alert) <> ARRAY[]::text[]
    OR public.field_report_notification_channels(notification) <> ARRAY[]::text[] THEN
    RAISE EXCEPTION 'Removed setup allowed a pending request or follow-up';
  END IF;
  RAISE NOTICE 'PASS: missing, incomplete, paused, removed, default, manual, follow-up and selected-channel delivery checks';
END $$;
ROLLBACK;