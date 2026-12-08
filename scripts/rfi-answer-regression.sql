-- Disposable database regression: every fixture and notification is rolled back.
BEGIN;
DO $$
DECLARE
  org_lead uuid := gen_random_uuid();
  org_company uuid := gen_random_uuid();
  org_pending uuid := gen_random_uuid();
  project uuid := gen_random_uuid();
  lead_user uuid := gen_random_uuid();
  rfi uuid := gen_random_uuid();
  unrelated_rfi uuid := gen_random_uuid();
  co_lead uuid := gen_random_uuid();
  co_company uuid := gen_random_uuid();
  co_pending uuid := gen_random_uuid();
  denied boolean := false;
BEGIN
  INSERT INTO public.organizations(id, name, org_code, type) VALUES
    (org_lead, 'RFI regression lead company', left(org_lead::text, 8), 'TC'),
    (org_company, 'RFI regression company fallback', left(org_company::text, 8), 'TC'),
    (org_pending, 'RFI regression pending company', left(org_pending::text, 8), 'TC');
  INSERT INTO public.projects(id, organization_id, name)
    VALUES(project, org_lead, '[TEST] RFI answer regression');
  INSERT INTO public.project_participants(project_id, organization_id, role, invite_status, lead_pm_user_id) VALUES
    (project, org_lead, 'TC', 'ACCEPTED', lead_user),
    (project, org_company, 'TC', 'ACCEPTED', NULL),
    (project, org_pending, 'TC', 'INVITED', NULL);
  INSERT INTO public.rfis(id, project_id, rfi_number, title, question) VALUES
    (rfi, project, 'TMP', 'Regression linked RFI', 'Confirm the detail.'),
    (unrelated_rfi, project, 'TMP', 'Regression unlinked RFI', 'Confirm the other detail.');
  INSERT INTO public.change_orders(id, project_id, org_id, created_by_role, blocked_by_rfi_id) VALUES
    (co_lead, project, org_lead, 'TC', rfi),
    (co_company, project, org_company, 'TC', rfi),
    (co_pending, project, org_pending, 'TC', rfi);

  UPDATE public.rfis SET status='answered', answer='Use the specified detail.', answered_at=now() WHERE id=rfi;
  IF NOT EXISTS(SELECT 1 FROM public.rfis WHERE id=rfi AND status='answered' AND answer='Use the specified detail.') THEN
    RAISE EXCEPTION 'Linked RFI answer did not persist';
  END IF;
  IF (SELECT count(*) FROM public.notifications WHERE entity_id=co_lead AND type='RFI_ANSWERED' AND recipient_org_id=org_lead AND recipient_user_id=lead_user AND action_url='/project/' || project || '/change-orders/' || co_lead) <> 1 THEN
    RAISE EXCEPTION 'Linked order must notify its company lead once';
  END IF;
  IF (SELECT count(*) FROM public.notifications WHERE entity_id=co_company AND type='RFI_ANSWERED' AND recipient_org_id=org_company AND recipient_user_id IS NULL) <> 1 THEN
    RAISE EXCEPTION 'No lead must use the company-wide recipient';
  END IF;
  IF EXISTS(SELECT 1 FROM public.notifications WHERE entity_id=co_pending AND type='RFI_ANSWERED') THEN
    RAISE EXCEPTION 'Pending participant must not receive an unblocked alert';
  END IF;
  UPDATE public.rfis SET answer='Updated detail.' WHERE id=rfi;
  IF (SELECT count(*) FROM public.notifications WHERE entity_id IN (co_lead,co_company) AND type='RFI_ANSWERED') <> 2 THEN
    RAISE EXCEPTION 'Answer edits must not duplicate the transition alert';
  END IF;
  UPDATE public.rfis SET status='answered', answer='Confirmed.' WHERE id=unrelated_rfi;
  IF NOT EXISTS(SELECT 1 FROM public.rfis WHERE id=unrelated_rfi AND status='answered' AND answer='Confirmed.') THEN
    RAISE EXCEPTION 'Unlinked RFI answer did not persist';
  END IF;
  BEGIN
    PERFORM public.complete_project_adoption(project, org_lead, NULL, NULL);
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Not authorized to complete setup for this project' THEN RAISE; END IF;
    denied := true;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'Anonymous adoption must remain denied'; END IF;
  RAISE NOTICE 'PASS: linked and unlinked answers, lead and company routing, accepted participants, no duplicate alerts, adoption authorization';
END;
$$;
ROLLBACK;