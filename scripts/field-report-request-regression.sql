-- Disposable regression for the Request Field Report button.
-- Uses the Strohm Residence chain (General Contractor -> Subcontractor -> Crew); the final RAISE rolls everything back.
DO $$
DECLARE
  project uuid := '766989ad-4051-4547-bb47-4ed865ef6e9a';
  gc_user uuid := '355168af-4cbc-4478-9070-73fca3ba5006';
  sub_user uuid := '6c1b9e1e-b4b7-464e-92f2-6dbf9818f105';
  sub_org uuid := '12ba4ad9-c7aa-41a2-964c-d9f7716ff3bd';
  crew_org uuid := 'a59cd1fd-8527-41a6-a21d-30d0f9fa11ad';
  day date := (now() AT TIME ZONE 'America/Denver')::date;
  n int; msg text; ok boolean; before int;
BEGIN
  -- start from a clean day for both hired companies
  DELETE FROM field_reports WHERE project_id = project AND report_date = day;
  DELETE FROM nudge_log WHERE entity_type = 'field_report_request' AND entity_id = project;

  -- signed out: nothing offered, nothing sent
  PERFORM set_config('request.jwt.claims', '{}', true);
  IF EXISTS (SELECT 1 FROM field_report_request_targets(project)) THEN RAISE EXCEPTION 'signed-out caller saw targets'; END IF;
  ok := false; BEGIN PERFORM request_field_report(project, sub_org); EXCEPTION WHEN OTHERS THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'signed-out request was accepted'; END IF;

  -- General Contractor: may ask its Subcontractor only, never the Crew
  PERFORM set_config('request.jwt.claims', json_build_object('sub', gc_user)::text, true);
  IF (SELECT array_agg(org_id) FROM field_report_request_targets(project)) IS DISTINCT FROM ARRAY[sub_org] THEN
    RAISE EXCEPTION 'General Contractor targets wrong: %', (SELECT string_agg(org_name || ':' || state, ', ') FROM field_report_request_targets(project));
  END IF;
  ok := false; BEGIN PERFORM request_field_report(project, crew_org); EXCEPTION WHEN OTHERS THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'General Contractor could skip a level'; END IF;
  n := request_field_report(project, sub_org);
  IF n < 1 OR (SELECT count(*) FROM notifications WHERE event_key LIKE 'field_report_request:' || day || ':' || project || ':' || sub_org || ':%'
      AND type = 'FIELD_REPORT_REMINDER' AND recipient_org_id = sub_org AND recipient_user_id IS NOT NULL
      AND action_url = '/project/' || project || '/daily-reports' AND title LIKE '% requested today''s Field Report') <> n THEN
    RAISE EXCEPTION 'Subcontractor alert missing or malformed (%).', n;
  END IF;
  IF (SELECT state FROM field_report_request_targets(project)) <> 'requested' THEN RAISE EXCEPTION 'state not requested'; END IF;
  SELECT count(*) INTO before FROM notifications WHERE event_key LIKE 'field_report_request:%';
  msg := NULL; BEGIN PERFORM request_field_report(project, sub_org); EXCEPTION WHEN OTHERS THEN msg := SQLERRM; END;
  IF msg IS NULL OR msg NOT LIKE 'cooldown:%' OR (SELECT count(*) FROM notifications WHERE event_key LIKE 'field_report_request:%') <> before THEN
    RAISE EXCEPTION 'second request the same day was not refused: %', msg;
  END IF;

  -- Subcontractor: may ask its Crew; refused once the Crew submitted today
  PERFORM set_config('request.jwt.claims', json_build_object('sub', sub_user)::text, true);
  IF NOT EXISTS (SELECT 1 FROM field_report_request_targets(project) WHERE org_id = crew_org AND state = 'can_request') THEN
    RAISE EXCEPTION 'Subcontractor cannot ask its Crew';
  END IF;
  INSERT INTO field_reports (project_id, crew_org_id, reviewer_org_id, report_date, created_by, status)
    VALUES (project, crew_org, sub_org, day, sub_user, 'submitted');
  msg := NULL; BEGIN PERFORM request_field_report(project, crew_org); EXCEPTION WHEN OTHERS THEN msg := SQLERRM; END;
  IF msg IS NULL OR msg NOT LIKE 'already:%' THEN RAISE EXCEPTION 'request after a submitted report was not refused: %', msg; END IF;

  RAISE EXCEPTION 'ROLLBACK_OK: all checks passed, % alert(s) for the Subcontractor, nothing saved', n;
END $$;
