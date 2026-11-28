DO $$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.confirm_crew_pricing_review(uuid,jsonb)'::regprocedure) INTO f;
 f:=replace(f,' OR s.procurement_snapshot IS DISTINCT FROM public._co_procurement_snapshot(s.co_id)','');
 f:=replace(f,'AND procurement_snapshot=s.procurement_snapshot;','AND procurement_snapshot=s.procurement_snapshot AND s.procurement_snapshot=public._co_procurement_snapshot(s.co_id);');
 EXECUTE f;
 SELECT pg_get_functiondef('public.capture_crew_submission()'::regprocedure) INTO f;
 f:=replace(f,'procurement_snapshot=public._co_procurement_snapshot(c.id)','procurement_snapshot=COALESCE(procurement_snapshot,public._co_procurement_snapshot(c.id))');
 EXECUTE f;
END $$;
CREATE FUNCTION public.restore_reverted_crew_agreement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; s public.co_crew_submissions; cid uuid; oid uuid;
BEGIN
 IF current_setting('app.restoring_crew_version',true)='on' THEN RETURN NULL; END IF;
 r:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 cid:=(r->>'co_id')::uuid; oid:=(r->>'org_id')::uuid;
 SELECT * INTO s FROM public.co_crew_submissions WHERE co_id=cid AND from_org_id=oid AND state='accepted' ORDER BY version DESC LIMIT 1;
 IF s.id IS NULL OR s.decisions_snapshot IS NULL OR s.entries_snapshot IS DISTINCT FROM public._crew_entries_snapshot(cid,oid) OR s.scope_snapshot IS DISTINCT FROM public._co_billing_snapshot(cid,oid) OR s.procurement_snapshot IS DISTINCT FROM public._co_procurement_snapshot(cid) OR EXISTS(SELECT 1 FROM public.co_crew_submissions WHERE co_id=cid AND from_org_id=oid AND version>s.version) THEN RETURN NULL; END IF;
 PERFORM set_config('app.restoring_crew_version','on',true);
 PERFORM set_config('app.crew_labor_review','on',true);
 UPDATE public.co_labor_entries e SET crew_review_status=d->>'decision',crew_rejection_note=d->>'note',crew_reviewed_at=s.reviewed_at,crew_reviewed_by_user_id=s.reviewed_by FROM jsonb_array_elements(s.decisions_snapshot) d WHERE e.id=(d->>'id')::uuid AND e.co_id=cid AND e.org_id=oid;
 UPDATE public.change_order_collaborators SET status='completed',updated_at=now() WHERE co_id=cid AND organization_id=oid AND status='active';
 UPDATE public.co_corrections SET state='clean',approved_version=version,submitted_version=version,scope_snapshot=s.scope_snapshot,approved_scope_snapshot=s.scope_snapshot,decided_at=s.reviewed_at,decided_by=s.reviewed_by WHERE co_id=cid AND from_org_id=oid AND state='needs_correction' AND revision_id IS NULL AND (procurement_snapshot IS NULL OR procurement_snapshot=s.procurement_snapshot);
 PERFORM set_config('app.restoring_crew_version','off',true);
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.restore_reverted_crew_agreement() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER zz_restore_reverted_crew_agreement AFTER INSERT OR UPDATE OR DELETE ON public.co_labor_entries FOR EACH ROW EXECUTE FUNCTION public.restore_reverted_crew_agreement();
DO $$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.capture_crew_submission()'::regprocedure) INTO f;
 f:=replace(f,'IF NEW.status<>''completed''','IF current_setting(''app.restoring_crew_version'',true)=''on'' THEN RETURN NEW; END IF;
 IF NEW.status<>''completed'''); EXECUTE f;
 SELECT pg_get_functiondef('public.log_crew_entry_review_event()'::regprocedure) INTO f;
 f:=replace(f,'BEGIN','BEGIN
 IF current_setting(''app.restoring_crew_version'',true)=''on'' THEN RETURN NEW; END IF;'); EXECUTE f;
END $$;