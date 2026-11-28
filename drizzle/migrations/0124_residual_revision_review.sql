DO $$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.capture_crew_submission()'::regprocedure) INTO f;
 f:=replace(f,'SELECT COALESCE(max(version),0)+1 INTO v', 'IF EXISTS(SELECT 1 FROM public.co_corrections WHERE co_id=c.id AND from_org_id=NEW.organization_id AND version>approved_version) AND NOT EXISTS(SELECT 1 FROM public.co_labor_entries WHERE co_id=c.id AND org_id=NEW.organization_id AND entered_by_role=''FC'' AND NOT is_actual_cost AND crew_review_status=''pending'') THEN
 PERFORM set_config(''app.crew_labor_review'',''on'',true);
 UPDATE public.co_labor_entries SET crew_review_status=''pending'',crew_reviewed_at=NULL,crew_reviewed_by_user_id=NULL,crew_rejection_note=NULL WHERE co_id=c.id AND org_id=NEW.organization_id AND entered_by_role=''FC'' AND NOT is_actual_cost;
 END IF;
 SELECT COALESCE(max(version),0)+1 INTO v');
 EXECUTE f;
 SELECT pg_get_functiondef('public.confirm_crew_pricing_review(uuid,jsonb)'::regprocedure) INTO f;
 f:=replace(f,'IF a<n THEN UPDATE', 'IF a=n THEN
 UPDATE public.co_corrections SET state=''needs_correction'' WHERE co_id=s.co_id AND from_org_id=s.from_org_id AND state=''pending'' AND version>approved_version AND procurement_snapshot IS DISTINCT FROM public._co_procurement_snapshot(s.co_id);
 END IF;
 IF a<n THEN UPDATE');
 EXECUTE f;
END $$;