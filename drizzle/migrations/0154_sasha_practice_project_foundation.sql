ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS is_practice boolean NOT NULL DEFAULT false;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.projects.is_practice IS 'Practice project used by Sasha demos; sample data only, alerts suppressed.';
COMMENT ON COLUMN public.organizations.is_sample IS 'Stand-in partner company that exists only inside practice projects.';
CREATE UNIQUE INDEX IF NOT EXISTS projects_one_practice_per_org ON public.projects (organization_id) WHERE is_practice;

-- Only trusted setup code may set the practice / sample markers.
CREATE OR REPLACE FUNCTION public.guard_practice_markers()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR current_setting('app.practice_setup', true) = 'on' THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'projects' THEN
    IF (TG_OP = 'INSERT' AND NEW.is_practice) OR (TG_OP = 'UPDATE' AND NEW.is_practice IS DISTINCT FROM OLD.is_practice) THEN
      RAISE EXCEPTION 'The practice project marker cannot be changed' USING errcode = '42501';
    END IF;
  ELSE
    IF (TG_OP = 'INSERT' AND NEW.is_sample) OR (TG_OP = 'UPDATE' AND NEW.is_sample IS DISTINCT FROM OLD.is_sample) THEN
      RAISE EXCEPTION 'The sample company marker cannot be changed' USING errcode = '42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS guard_practice_marker ON public.projects;
CREATE TRIGGER guard_practice_marker BEFORE INSERT OR UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.guard_practice_markers();
DROP TRIGGER IF EXISTS guard_sample_marker ON public.organizations;
CREATE TRIGGER guard_sample_marker BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.guard_practice_markers();

-- No alerts of any kind for practice projects or sample companies.
CREATE OR REPLACE FUNCTION public.skip_practice_notifications()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_pid uuid;
BEGIN
  IF NEW.recipient_org_id IS NOT NULL AND EXISTS (SELECT 1 FROM organizations o WHERE o.id = NEW.recipient_org_id AND o.is_sample) THEN
    RETURN NULL;
  END IF;
  IF NEW.recipient_user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM user_org_roles r JOIN organizations o ON o.id = r.organization_id
    WHERE r.user_id = NEW.recipient_user_id AND o.is_sample) THEN
    RETURN NULL;
  END IF;
  v_pid := NULLIF(substring(COALESCE(NEW.action_url, '') from '/project/([0-9a-fA-F-]{36})'), '')::uuid;
  IF v_pid IS NULL AND NEW.entity_id IS NOT NULL THEN
    IF lower(COALESCE(NEW.entity_type, '')) = 'change_order' THEN
      SELECT project_id INTO v_pid FROM change_orders WHERE id = NEW.entity_id;
    ELSIF lower(COALESCE(NEW.entity_type, '')) = 'invoice' THEN
      SELECT project_id INTO v_pid FROM invoices WHERE id = NEW.entity_id;
    ELSIF lower(COALESCE(NEW.entity_type, '')) = 'project' THEN
      v_pid := NEW.entity_id;
    END IF;
  END IF;
  IF v_pid IS NOT NULL AND EXISTS (SELECT 1 FROM projects p WHERE p.id = v_pid AND p.is_practice) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS a_skip_practice_notifications ON public.notifications;
CREATE TRIGGER a_skip_practice_notifications BEFORE INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.skip_practice_notifications();

-- Opens (creating on first use) the caller's company practice project.
CREATE OR REPLACE FUNCTION public.ensure_practice_project()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org record;
  v_profile record;
  v_pid uuid;
  v_gc uuid;
  v_gc_user uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authorized' USING errcode = '42501'; END IF;
  SELECT o.id, o.name, o.type, o.trade INTO v_org
  FROM user_org_roles r JOIN organizations o ON o.id = r.organization_id
  WHERE r.user_id = v_uid AND NOT o.is_sample
  ORDER BY r.created_at LIMIT 1;
  IF v_org.id IS NULL THEN RAISE EXCEPTION 'Join a company before opening the practice project'; END IF;
  IF v_org.type <> 'TC' THEN
    RAISE EXCEPTION 'The practice project is not available for this kind of company yet';
  END IF;

  SELECT id INTO v_pid FROM projects WHERE organization_id = v_org.id AND is_practice;
  IF v_pid IS NOT NULL THEN
    INSERT INTO project_members (project_id, user_id, organization_id, added_by)
    VALUES (v_pid, v_uid, v_org.id, v_uid) ON CONFLICT DO NOTHING;
    RETURN v_pid;
  END IF;

  SELECT id INTO v_gc FROM organizations WHERE is_sample AND type = 'GC' ORDER BY created_at LIMIT 1;
  SELECT r.user_id INTO v_gc_user FROM user_org_roles r WHERE r.organization_id = v_gc ORDER BY r.created_at LIMIT 1;
  IF v_gc IS NULL OR v_gc_user IS NULL THEN RAISE EXCEPTION 'The practice project is not set up yet'; END IF;
  SELECT email, full_name INTO v_profile FROM profiles WHERE user_id = v_uid;

  PERFORM set_config('app.practice_setup', 'on', true);
  INSERT INTO projects (name, description, project_type, address, city, state, zip, created_by, created_by_org_id,
                        organization_id, status, contract_mode, retainage_percent, is_practice)
  VALUES ('Practice Project (sample data)',
          'A safe place to try Ontime. Everything here is sample data and no alerts are sent.',
          'custom_home', jsonb_build_object('street', '100 Sample Street'), 'Denver', 'CO', '80202',
          v_uid, v_org.id, v_org.id, 'active', 'fixed', 10, true)
  RETURNING id INTO v_pid;

  INSERT INTO project_participants (project_id, organization_id, role, invite_status, invited_by, accepted_at, material_responsibility)
  VALUES (v_pid, v_org.id, 'TC', 'ACCEPTED', v_uid, now(), 'TC');
  INSERT INTO project_participants (project_id, organization_id, role, invite_status, invited_by, accepted_at)
  VALUES (v_pid, v_gc, 'GC', 'ACCEPTED', v_uid, now());

  INSERT INTO project_team (project_id, org_id, user_id, role, trade, invited_email, invited_name, invited_org_name,
                            invited_by_user_id, status, accepted_at)
  VALUES (v_pid, v_org.id, v_uid, 'Subcontractor', v_org.trade, COALESCE(v_profile.email, ''), COALESCE(v_profile.full_name, ''),
          v_org.name, v_uid, 'Accepted', now());
  INSERT INTO project_team (project_id, org_id, user_id, role, invited_email, invited_name, invited_org_name,
                            invited_by_user_id, status, accepted_at)
  SELECT v_pid, v_gc, v_gc_user, 'General Contractor', '', 'Sam Carter (sample)', o.name, v_uid, 'Accepted', now()
  FROM organizations o WHERE o.id = v_gc;

  INSERT INTO project_scope_details (project_id, home_type, floors, stories, foundation_type, roof_type, siding_included)
  VALUES (v_pid, 'custom_home', 2, 2, 'Slab', 'Gable', true);

  INSERT INTO project_contracts (project_id, from_org_id, to_org_id, from_role, to_role, trade, contract_sum,
                                 retainage_percent, created_by_user_id, status, material_responsibility, accepted_at)
  VALUES (v_pid, v_org.id, v_gc, 'Subcontractor', 'General Contractor', v_org.trade, 120000, 10, v_uid, 'Active', 'TC', now());

  RETURN v_pid;
END $$;

-- The sample General Contractor's approval, available only inside a practice project.
CREATE OR REPLACE FUNCTION public.practice_partner_approve_order(_co_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  c record;
  v_partner uuid;
  v_claims text := current_setting('request.jwt.claims', true);
  v_sub text := current_setting('request.jwt.claim.sub', true);
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authorized' USING errcode = '42501'; END IF;
  SELECT co.id, co.project_id, co.org_id, co.assigned_to_org_id INTO c FROM change_orders co WHERE co.id = _co_id;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM projects p WHERE p.id = c.project_id AND p.is_practice) OR NOT can_see_project(c.project_id) THEN
    RAISE EXCEPTION 'Sample approvals work only inside your practice project' USING errcode = '42501';
  END IF;
  SELECT r.user_id INTO v_partner
  FROM user_org_roles r JOIN organizations o ON o.id = r.organization_id
  WHERE o.is_sample AND o.type = 'GC' AND o.id IN (c.org_id, c.assigned_to_org_id)
  ORDER BY r.created_at LIMIT 1;
  IF v_partner IS NULL THEN RAISE EXCEPTION 'This order is not addressed to the sample General Contractor'; END IF;

  PERFORM set_config('request.jwt.claim.sub', v_partner::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_partner, 'role', 'authenticated')::text, true);
  v_result := approve_change_order_atomic(_co_id);
  PERFORM set_config('request.jwt.claim.sub', COALESCE(v_sub, ''), true);
  PERFORM set_config('request.jwt.claims', COALESCE(v_claims, ''), true);
  RETURN v_result;
END $$;

REVOKE ALL ON FUNCTION public.ensure_practice_project() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.practice_partner_approve_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_practice_project() TO authenticated;
GRANT EXECUTE ON FUNCTION public.practice_partner_approve_order(uuid) TO authenticated;