ALTER TABLE public.co_crew_submissions ADD COLUMN decisions_snapshot jsonb;
UPDATE public.co_crew_submissions s SET decisions_snapshot=(SELECT jsonb_agg(jsonb_build_object('id',e.id,'decision',e.crew_review_status,'note',e.crew_rejection_note) ORDER BY e.id) FROM public.co_labor_entries e WHERE e.co_id=s.co_id AND e.org_id=s.from_org_id AND e.entered_by_role='FC' AND NOT e.is_actual_cost) WHERE s.reviewed_at IS NOT NULL;
INSERT INTO public.co_crew_submissions(co_id,from_org_id,to_org_id,version,entries_snapshot,scope_snapshot,procurement_snapshot,state,submitted_at,submitted_by)
 SELECT c.id,c.org_id,COALESCE(c.originating_org_id,c.assigned_to_org_id),1,public._crew_entries_snapshot(c.id,c.org_id),public._co_billing_snapshot(c.id,c.org_id),public._co_procurement_snapshot(c.id),CASE WHEN c.crew_approved_at IS NOT NULL THEN 'accepted' ELSE 'pending' END,COALESCE(c.submitted_at,c.created_at),c.created_by_user_id
 FROM public.change_orders c WHERE c.created_by_role='FC' AND c.submitted_at IS NOT NULL AND COALESCE(c.originating_org_id,c.assigned_to_org_id)<>c.org_id AND NOT EXISTS(SELECT 1 FROM public.co_crew_submissions s WHERE s.co_id=c.id AND s.from_org_id=c.org_id)
 AND EXISTS(SELECT 1 FROM public.organizations WHERE id=COALESCE(c.originating_org_id,c.assigned_to_org_id) AND type='TC');
CREATE FUNCTION public.capture_creator_crew_submission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v integer;
BEGIN
 IF NEW.created_by_role<>'FC' OR NEW.status<>'submitted' OR OLD.status='submitted' OR NOT public.user_in_org(auth.uid(),NEW.org_id) OR NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=NEW.assigned_to_org_id AND type='TC') THEN RETURN NEW; END IF;
 IF public._crew_entries_snapshot(NEW.id,NEW.org_id)='[]'::jsonb THEN RETURN NEW; END IF;
 SELECT COALESCE(max(version),0)+1 INTO v FROM public.co_crew_submissions WHERE co_id=NEW.id AND from_org_id=NEW.org_id;
 INSERT INTO public.co_crew_submissions(co_id,from_org_id,to_org_id,version,entries_snapshot,scope_snapshot,procurement_snapshot,submitted_by) VALUES(NEW.id,NEW.org_id,NEW.assigned_to_org_id,v,public._crew_entries_snapshot(NEW.id,NEW.org_id),public._co_billing_snapshot(NEW.id,NEW.org_id),public._co_procurement_snapshot(NEW.id),auth.uid());
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.capture_creator_crew_submission() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_creator_crew_submission AFTER UPDATE OF status ON public.change_orders FOR EACH ROW EXECUTE FUNCTION public.capture_creator_crew_submission();
CREATE FUNCTION public.reopen_changed_crew_handoff() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; o jsonb; oid uuid; cid uuid;
BEGIN
 r:=CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 o:=CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
 IF TG_OP='UPDATE' AND (r-ARRAY['crew_review_status','crew_reviewed_by_user_id','crew_reviewed_at','crew_rejection_note','gc_approved','gc_approved_at'])=(o-ARRAY['crew_review_status','crew_reviewed_by_user_id','crew_reviewed_at','crew_rejection_note','gc_approved','gc_approved_at']) THEN RETURN NULL; END IF;
 IF r->>'entered_by_role'<>'FC' OR COALESCE((r->>'is_actual_cost')::boolean,false) THEN RETURN NULL; END IF;
 oid:=(r->>'org_id')::uuid; cid:=(r->>'co_id')::uuid;
 UPDATE public.change_order_collaborators SET status='active',updated_at=now() WHERE co_id=cid AND organization_id=oid AND status='completed';
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.reopen_changed_crew_handoff() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER reopen_changed_crew_handoff AFTER INSERT OR UPDATE OR DELETE ON public.co_labor_entries FOR EACH ROW EXECUTE FUNCTION public.reopen_changed_crew_handoff();
DO $$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.confirm_crew_pricing_review(uuid,jsonb)'::regprocedure) INTO f;
 f:=replace(f,'PERFORM set_config(''app.atomic_crew_review'',''on'',true);','PERFORM set_config(''app.crew_submission_version'',s.version::text,true);
 PERFORM set_config(''app.atomic_crew_review'',''on'',true);');
 f:=replace(f,'reviewed_by=auth.uid() WHERE id=s.id;', 'reviewed_by=auth.uid(),decisions_snapshot=(SELECT jsonb_agg(jsonb_build_object(''id'',e.id,''decision'',e.crew_review_status,''note'',e.crew_rejection_note) ORDER BY e.id) FROM public.co_labor_entries e WHERE e.co_id=s.co_id AND e.org_id=s.from_org_id AND e.entered_by_role=''FC'' AND NOT e.is_actual_cost) WHERE id=s.id;
 IF c.created_by_role=''FC'' AND c.org_id=s.from_org_id AND c.assigned_to_org_id=s.to_org_id AND a>0 THEN PERFORM public.approve_crew_change_order(c.id,c.kept_internal); END IF;');
 EXECUTE f;
 SELECT pg_get_functiondef('public.log_crew_entry_review_event()'::regprocedure) INTO f;
 f:=replace(f,'party_org_ids, decided_at)','party_org_ids, decided_at, version)');
 f:=replace(f,'COALESCE(NEW.crew_reviewed_at, now()));','COALESCE(NEW.crew_reviewed_at, now()), NULLIF(current_setting(''app.crew_submission_version'',true),'''')::integer);');
 EXECUTE f;
 SELECT pg_get_functiondef('public.log_co_correction_review_event()'::regprocedure) INTO f;
 f:=replace(f,'COALESCE(NEW.decided_by,auth.uid())','CASE WHEN k=''pending'' THEN auth.uid() ELSE NEW.decided_by END');
 EXECUTE f;
END $$;
-- Accepted scope becomes the baseline for subsequent revisions, not the parent agreement status.
CREATE FUNCTION public.retain_accepted_correction_baseline() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.approved_scope_snapshot IS NULL THEN SELECT scope_snapshot INTO NEW.approved_scope_snapshot FROM public.co_crew_submissions WHERE co_id=NEW.co_id AND from_org_id=NEW.from_org_id AND state='accepted' ORDER BY version DESC LIMIT 1; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.retain_accepted_correction_baseline() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER retain_accepted_correction_baseline BEFORE INSERT OR UPDATE ON public.co_corrections FOR EACH ROW EXECUTE FUNCTION public.retain_accepted_correction_baseline();