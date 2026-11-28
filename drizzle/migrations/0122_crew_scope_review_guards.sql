DO $$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.approve_crew_change_order(uuid,boolean)'::regprocedure) INTO f;
 f:=replace(f,'UPDATE public.change_orders SET crew_approved_at=', 'IF EXISTS(SELECT 1 FROM public.co_labor_entries WHERE co_id=c.id AND entered_by_role=''FC'' AND NOT is_actual_cost) AND NOT EXISTS(SELECT 1 FROM public.co_crew_submissions WHERE co_id=c.id AND to_org_id=reviewer_org_id AND state IN (''accepted'',''partial'')) THEN RAISE EXCEPTION ''Confirm crew item decisions through the agreement review first''; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_org_roles u LEFT JOIN public.member_permissions p ON p.user_org_role_id=u.id WHERE u.user_id=auth.uid() AND u.organization_id=reviewer_org_id AND (u.is_admin OR COALESCE(p.can_approve_invoices,false))) THEN RAISE EXCEPTION ''Approval permission required'' USING ERRCODE=''42501''; END IF;
  UPDATE public.change_orders SET crew_approved_at=');
 EXECUTE f;
 SELECT pg_get_functiondef('public.track_co_correction()'::regprocedure) INTO f;
 f:=replace(f,'IF EXISTS(SELECT 1 FROM public.organizations WHERE id=oid AND type=''FC'') THEN', 'IF EXISTS(SELECT 1 FROM public.organizations WHERE id=oid AND type=''FC'') THEN
   IF TG_TABLE_NAME=''co_line_items'' THEN
    PERFORM set_config(''app.crew_labor_review'',''on'',true);
    UPDATE public.co_labor_entries SET crew_review_status=''pending'',crew_reviewed_at=NULL,crew_reviewed_by_user_id=NULL,crew_rejection_note=NULL WHERE co_id=cid AND org_id=oid AND entered_by_role=''FC'' AND NOT is_actual_cost AND co_line_item_id=(row_data->>''id'')::uuid;
   END IF;');
 EXECUTE f;
END $$;