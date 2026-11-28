DO $$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.reopen_changed_crew_handoff()'::regprocedure) INTO f;
 f:=replace(f,'UPDATE public.change_order_collaborators SET status=''active''', 'IF EXISTS(SELECT 1 FROM public.change_orders WHERE id=cid AND pricing_type IN (''tm'',''nte'') AND status IN (''approved'',''contracted'')) THEN
 IF public._crew_entries_snapshot(cid,oid)<>''[]''::jsonb THEN
 INSERT INTO public.co_crew_submissions(co_id,from_org_id,to_org_id,version,entries_snapshot,scope_snapshot,procurement_snapshot,submitted_by)
 SELECT c.id,oid,CASE WHEN c.org_id=oid THEN c.assigned_to_org_id ELSE c.org_id END,(SELECT COALESCE(max(version),0)+1 FROM public.co_crew_submissions WHERE co_id=cid AND from_org_id=oid),public._crew_entries_snapshot(cid,oid),public._co_billing_snapshot(cid,oid),public._co_procurement_snapshot(cid),auth.uid() FROM public.change_orders c WHERE c.id=cid;
 END IF;
 RETURN NULL;
 END IF;
 UPDATE public.change_order_collaborators SET status=''active''');
 EXECUTE f;
 SELECT pg_get_functiondef('public.confirm_crew_pricing_review(uuid,jsonb)'::regprocedure) INTO f;
 f:=replace(f,'OR EXISTS(SELECT 1 FROM public.change_order_collaborators WHERE co_id=s.co_id AND organization_id=s.from_org_id AND status<>''completed'')', 'OR (c.pricing_type=''fixed'' AND EXISTS(SELECT 1 FROM public.change_order_collaborators WHERE co_id=s.co_id AND organization_id=s.from_org_id AND status<>''completed''))');
 EXECUTE f;
END $$;