-- Disposable regression for the Field Report request setup (rules, direction, dispatch, standard-reminder hand-off).
-- Uses the Strohm Residence chain; the final RAISE rolls everything back.
DO $$
DECLARE
  project uuid := '766989ad-4051-4547-bb47-4ed865ef6e9a';
  gc_user uuid := '355168af-4cbc-4478-9070-73fca3ba5006';
  sub_user uuid := '6c1b9e1e-b4b7-464e-92f2-6dbf9818f105';
  crew_user uuid := 'eaf9eff1-b543-4359-bdf8-7aed80d4ba9a';
  sub_org uuid := '12ba4ad9-c7aa-41a2-964c-d9f7716ff3bd';
  crew_org uuid := 'a59cd1fd-8527-41a6-a21d-30d0f9fa11ad';
  day date := (now() AT TIME ZONE 'America/Denver')::date;
  all_days smallint[] := '{1,2,3,4,5,6,7}';
  rule uuid; rule2 uuid; n int; ok boolean; msg text;
BEGIN
  DELETE FROM field_reports WHERE project_id = project AND report_date = day;

  -- signed out: nothing listed, nothing saved
  PERFORM set_config('request.jwt.claims', '{}', true);
  IF EXISTS (SELECT 1 FROM field_report_request_options()) THEN RAISE EXCEPTION 'signed-out caller saw options'; END IF;
  ok := false; BEGIN PERFORM save_field_report_request_rule(NULL, project, crew_org, NULL, 'daily_report', all_days, '15:00', true, true, true, '17:00', true); EXCEPTION WHEN OTHERS THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'signed-out save accepted'; END IF;

  -- General Contractor: may set up its Subcontractor only, never the Crew
  PERFORM set_config('request.jwt.claims', json_build_object('sub', gc_user)::text, true);
  ok := false; BEGIN PERFORM save_field_report_request_rule(NULL, project, crew_org, NULL, 'daily_report', all_days, '15:00', true, true, true, NULL, true); EXCEPTION WHEN OTHERS THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'General Contractor could skip a level'; END IF;
  rule2 := save_field_report_request_rule(NULL, project, sub_org, NULL, 'progress_photos', '{5}', '12:00', false, true, true, NULL, true);

  -- Subcontractor: sets up its Crew; sees its own rule as sent and the contractor's as received
  PERFORM set_config('request.jwt.claims', json_build_object('sub', sub_user)::text, true);
  IF NOT EXISTS (SELECT 1 FROM field_report_request_options() WHERE project_id = project AND target_org_id = crew_org) THEN RAISE EXCEPTION 'Subcontractor cannot choose its Crew'; END IF;
  msg := NULL; BEGIN PERFORM save_field_report_request_rule(NULL, project, crew_org, NULL, 'daily_report', all_days, '15:30', true, true, true, NULL, true); EXCEPTION WHEN OTHERS THEN msg := SQLERRM; END;
  IF msg IS NULL OR msg NOT LIKE '%on the hour%' THEN RAISE EXCEPTION 'half-hour time accepted: %', msg; END IF;
  msg := NULL; BEGIN PERFORM save_field_report_request_rule(NULL, project, crew_org, NULL, 'daily_report', all_days, '15:00', true, true, true, '15:00', true); EXCEPTION WHEN OTHERS THEN msg := SQLERRM; END;
  IF msg IS NULL THEN RAISE EXCEPTION 'second request not later than the first was accepted'; END IF;
  msg := NULL; BEGIN PERFORM save_field_report_request_rule(NULL, project, crew_org, sub_user, 'daily_report', all_days, '15:00', true, true, true, NULL, true); EXCEPTION WHEN OTHERS THEN msg := SQLERRM; END;
  IF msg IS NULL THEN RAISE EXCEPTION 'recipient outside the hired company was accepted'; END IF;
  rule := save_field_report_request_rule(NULL, project, crew_org, crew_user, 'daily_report', all_days, '15:00', true, false, true, '17:00', true);
  msg := NULL; BEGIN PERFORM save_field_report_request_rule(NULL, project, crew_org, NULL, 'daily_report', all_days, '16:00', true, true, true, NULL, true); EXCEPTION WHEN OTHERS THEN msg := SQLERRM; END;
  IF msg IS NULL THEN RAISE EXCEPTION 'duplicate request accepted'; END IF;
  IF (SELECT direction FROM list_field_report_request_rules() WHERE id = rule) <> 'sent'
     OR (SELECT direction FROM list_field_report_request_rules() WHERE id = rule2) <> 'received' THEN RAISE EXCEPTION 'directions wrong for the Subcontractor'; END IF;
  ok := false; BEGIN PERFORM set_field_report_request_rule_enabled(rule2, false); EXCEPTION WHEN OTHERS THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'Subcontractor paused the contractor''s request'; END IF;

  -- Crew: sees it, cannot change or remove it
  PERFORM set_config('request.jwt.claims', json_build_object('sub', crew_user)::text, true);
  IF (SELECT direction FROM list_field_report_request_rules() WHERE id = rule) <> 'received' THEN RAISE EXCEPTION 'Crew does not see the request made of it'; END IF;
  IF EXISTS (SELECT 1 FROM list_field_report_request_rules() WHERE id = rule2) THEN RAISE EXCEPTION 'Crew saw the contractor''s request to the Subcontractor'; END IF;
  ok := false; BEGIN PERFORM delete_field_report_request_rule(rule); EXCEPTION WHEN OTHERS THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'Crew removed a request made of it'; END IF;
  ok := false; BEGIN PERFORM save_field_report_request_rule(rule, project, crew_org, NULL, 'daily_report', all_days, '09:00', true, true, true, NULL, true); EXCEPTION WHEN OTHERS THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'Crew edited a request made of it'; END IF;

  -- The standard reminder steps aside for the daily-report request
  IF EXISTS (SELECT 1 FROM field_report_reminder_targets(day, 'all') WHERE project_id = project AND org_id = crew_org) THEN
    RAISE EXCEPTION 'standard reminder still targets the Crew';
  END IF;

  -- Dispatch: nothing before the hour, once at the hour with the chosen channels, never twice
  PERFORM set_config('request.jwt.claims', '{}', true);
  PERFORM send_field_report_request_rules((day + time '14:02') AT TIME ZONE 'America/Denver');
  IF EXISTS (SELECT 1 FROM field_report_request_log WHERE rule_id = rule) THEN RAISE EXCEPTION 'sent before its time'; END IF;
  PERFORM send_field_report_request_rules((day + time '15:02') AT TIME ZONE 'America/Denver');
  SELECT count(*) INTO n FROM notifications WHERE event_key = 'field_report_rule:' || day || ':' || rule || ':ask:' || crew_user
    AND recipient_user_id = crew_user AND delivery_channels = ARRAY['sms'] AND title LIKE '% requested today''s Field Report';
  IF n <> 1 THEN RAISE EXCEPTION 'request alert missing or wrong channels (%)', n; END IF;
  PERFORM send_field_report_request_rules((day + time '16:02') AT TIME ZONE 'America/Denver');
  IF (SELECT count(*) FROM notifications WHERE event_key LIKE 'field_report_rule:' || day || ':' || rule || ':ask:%') <> 1 THEN RAISE EXCEPTION 'request sent twice'; END IF;

  -- Still missing at the second time: ask again and tell the person who set it up
  PERFORM send_field_report_request_rules((day + time '17:02') AT TIME ZONE 'America/Denver');
  IF NOT EXISTS (SELECT 1 FROM notifications WHERE event_key = 'field_report_rule:' || day || ':' || rule || ':followup:' || crew_user)
     OR NOT EXISTS (SELECT 1 FROM notifications WHERE event_key = 'field_report_rule:' || day || ':' || rule || ':missed' AND recipient_user_id = sub_user AND delivery_channels = ARRAY['sms']) THEN
    RAISE EXCEPTION 'second request or heads-up missing';
  END IF;

  -- A submitted report skips the request
  DELETE FROM field_report_request_log WHERE rule_id = rule;
  INSERT INTO field_reports (project_id, crew_org_id, reviewer_org_id, report_date, created_by, status) VALUES (project, crew_org, sub_org, day, crew_user, 'submitted');
  PERFORM send_field_report_request_rules((day + time '15:02') AT TIME ZONE 'America/Denver');
  IF (SELECT outcome FROM field_report_request_log WHERE rule_id = rule AND step = 'ask') <> 'skipped_submitted' THEN RAISE EXCEPTION 'submitted report did not skip the request'; END IF;

  -- A paused request sends nothing
  DELETE FROM field_reports WHERE project_id = project AND report_date = day;
  DELETE FROM field_report_request_log WHERE rule_id = rule;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', sub_user)::text, true);
  PERFORM set_field_report_request_rule_enabled(rule, false);
  PERFORM send_field_report_request_rules((day + time '15:02') AT TIME ZONE 'America/Denver');
  IF EXISTS (SELECT 1 FROM field_report_request_log WHERE rule_id = rule) THEN RAISE EXCEPTION 'paused request was sent'; END IF;

  RAISE EXCEPTION 'ROLLBACK_OK: all request-setup checks passed, nothing saved';
END $$;
