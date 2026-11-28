CREATE TABLE public.co_crew_submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), co_id uuid NOT NULL REFERENCES public.change_orders(id) ON DELETE CASCADE,
 from_org_id uuid NOT NULL, to_org_id uuid NOT NULL, version integer NOT NULL,
 entries_snapshot jsonb NOT NULL, scope_snapshot jsonb NOT NULL, procurement_snapshot jsonb NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','partial','returned')),
 submitted_at timestamptz NOT NULL DEFAULT now(), submitted_by uuid, reviewed_at timestamptz, reviewed_by uuid,
 UNIQUE(co_id,from_org_id,version)
);
GRANT SELECT ON public.co_crew_submissions TO authenticated;
GRANT ALL ON public.co_crew_submissions TO service_role;
ALTER TABLE public.co_crew_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Crew agreement parties read submissions" ON public.co_crew_submissions FOR SELECT TO authenticated USING (public.can_see_project((SELECT project_id FROM public.change_orders WHERE id=co_id)) AND (public.user_in_org(auth.uid(),from_org_id) OR public.user_in_org(auth.uid(),to_org_id)));
ALTER TABLE public.co_corrections ADD COLUMN approved_scope_snapshot jsonb, ADD COLUMN procurement_snapshot jsonb, ADD COLUMN decided_by uuid;
ALTER TABLE public.co_review_events ADD COLUMN version integer, ADD COLUMN event_kind text NOT NULL DEFAULT 'item';
CREATE FUNCTION public._crew_entries_snapshot(_co_id uuid,_org_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT COALESCE(jsonb_agg(to_jsonb(e)-ARRAY['crew_review_status','crew_reviewed_by_user_id','crew_reviewed_at','crew_rejection_note'] ORDER BY e.id),'[]'::jsonb) FROM public.co_labor_entries e WHERE e.co_id=_co_id AND e.org_id=_org_id AND e.entered_by_role='FC' AND NOT e.is_actual_cost
$$;
CREATE FUNCTION public._co_procurement_snapshot(_co_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('header',jsonb_build_array(c.materials_responsible,c.equipment_responsible,c.co_material_responsible_override,c.co_equipment_responsible_override),'materials',COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.id) FROM public.co_material_items m WHERE m.co_id=c.id),'[]'::jsonb),'equipment',COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.id) FROM public.co_equipment_items e WHERE e.co_id=c.id),'[]'::jsonb)) FROM public.change_orders c WHERE c.id=_co_id
$$;
REVOKE ALL ON FUNCTION public._crew_entries_snapshot(uuid,uuid),public._co_procurement_snapshot(uuid) FROM PUBLIC,anon,authenticated;
-- Existing completed handoffs establish the initial version, without inventing earlier reviews.
INSERT INTO public.co_crew_submissions(co_id,from_org_id,to_org_id,version,entries_snapshot,scope_snapshot,procurement_snapshot,state,submitted_at,submitted_by,reviewed_at)
 SELECT k.co_id,k.organization_id,CASE WHEN c.org_id=k.organization_id THEN c.assigned_to_org_id ELSE c.org_id END,1,
 public._crew_entries_snapshot(c.id,k.organization_id),public._co_billing_snapshot(c.id,k.organization_id),public._co_procurement_snapshot(c.id),
 CASE WHEN NOT EXISTS(SELECT 1 FROM public.co_labor_entries e WHERE e.co_id=c.id AND e.org_id=k.organization_id AND e.entered_by_role='FC' AND NOT e.is_actual_cost AND COALESCE(e.crew_review_status,'pending')='pending') AND EXISTS(SELECT 1 FROM public.co_labor_entries e WHERE e.co_id=c.id AND e.org_id=k.organization_id AND e.entered_by_role='FC' AND NOT e.is_actual_cost) THEN
 CASE WHEN NOT EXISTS(SELECT 1 FROM public.co_labor_entries e WHERE e.co_id=c.id AND e.org_id=k.organization_id AND e.entered_by_role='FC' AND NOT e.is_actual_cost AND e.crew_review_status='rejected') THEN 'accepted' WHEN EXISTS(SELECT 1 FROM public.co_labor_entries e WHERE e.co_id=c.id AND e.org_id=k.organization_id AND e.entered_by_role='FC' AND NOT e.is_actual_cost AND e.crew_review_status='approved') THEN 'partial' ELSE 'returned' END ELSE 'pending' END,
 COALESCE(k.completed_at,k.updated_at),k.completed_by_user_id,
 (SELECT max(e.crew_reviewed_at) FROM public.co_labor_entries e WHERE e.co_id=c.id AND e.org_id=k.organization_id AND e.entered_by_role='FC' AND NOT e.is_actual_cost)
 FROM public.change_order_collaborators k JOIN public.change_orders c ON c.id=k.co_id
 WHERE k.status='completed' AND CASE WHEN c.org_id=k.organization_id THEN c.assigned_to_org_id ELSE c.org_id END IS NOT NULL;
CREATE FUNCTION public.capture_crew_submission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.change_orders; v integer;
BEGIN
 IF NEW.status<>'completed' OR (TG_OP='UPDATE' AND OLD.status='completed') THEN RETURN NEW; END IF;
 SELECT * INTO c FROM public.change_orders WHERE id=NEW.co_id FOR UPDATE;
 IF public._crew_entries_snapshot(c.id,NEW.organization_id)='[]'::jsonb THEN RAISE EXCEPTION 'Save your pricing before sending it'; END IF;
 SELECT COALESCE(max(version),0)+1 INTO v FROM public.co_crew_submissions WHERE co_id=c.id AND from_org_id=NEW.organization_id;
 INSERT INTO public.co_crew_submissions(co_id,from_org_id,to_org_id,version,entries_snapshot,scope_snapshot,procurement_snapshot,submitted_by)
 VALUES(c.id,NEW.organization_id,CASE WHEN c.org_id=NEW.organization_id THEN c.assigned_to_org_id ELSE c.org_id END,v,public._crew_entries_snapshot(c.id,NEW.organization_id),public._co_billing_snapshot(c.id,NEW.organization_id),public._co_procurement_snapshot(c.id),auth.uid());
 UPDATE public.co_corrections SET state='pending',submitted_version=version,submitted_at=now(),scope_snapshot=public._co_billing_snapshot(c.id,NEW.organization_id),procurement_snapshot=public._co_procurement_snapshot(c.id)
 WHERE co_id=c.id AND from_org_id=NEW.organization_id AND version>approved_version;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.capture_crew_submission() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_crew_submission AFTER INSERT OR UPDATE OF status ON public.change_order_collaborators FOR EACH ROW EXECUTE FUNCTION public.capture_crew_submission();
-- Keep the established tracker, but guard first-time crew pricing by its own submission baseline.
DO $$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.track_co_correction()'::regprocedure) INTO f;
 f:=replace(f,'IF NOT changed OR oid IS NULL THEN RETURN NULL; END IF;', 'IF NOT changed OR oid IS NULL THEN RETURN NULL; END IF;
 IF EXISTS(SELECT 1 FROM public.organizations WHERE id=oid AND type=''FC'') THEN
   UPDATE public.change_order_collaborators SET status=''active'',updated_at=now() WHERE co_id=cid AND organization_id=oid AND status=''completed'';
   IF NOT EXISTS(SELECT 1 FROM public.co_crew_submissions WHERE co_id=cid AND from_org_id=oid) AND NOT (c.created_by_role=''FC'' AND c.org_id=oid AND c.submitted_at IS NOT NULL) THEN RETURN NULL; END IF;
 END IF;');
 f:=replace(f,'''sort_order'',''created_at'',''ai_confidence'',''ai_reasoning''','''sort_order'',''created_at'',''ai_confidence'',''ai_reasoning'',''approval_status'',''approval_rejection_reason'',''approval_decided_by'',''approval_decided_at'',''completed_at'',''completed_by_user_id''');
 f:=replace(f,'changed_by=auth.uid();','changed_by=auth.uid(),to_org_id=EXCLUDED.to_org_id;');
 EXECUTE f;
END $$;
CREATE FUNCTION public.confirm_crew_pricing_review(_submission_id uuid,_decisions jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.co_crew_submissions; c public.change_orders; d jsonb; ids uuid[]; pending_ids uuid[]; n integer; a integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT * INTO s FROM public.co_crew_submissions WHERE id=_submission_id;
 SELECT * INTO c FROM public.change_orders WHERE id=s.co_id FOR UPDATE;
 SELECT * INTO s FROM public.co_crew_submissions WHERE id=_submission_id FOR UPDATE;
 IF s.id IS NULL OR NOT public.can_see_project(c.project_id) OR NOT EXISTS(SELECT 1 FROM public.user_org_roles u LEFT JOIN public.member_permissions p ON p.user_org_role_id=u.id WHERE u.user_id=auth.uid() AND u.organization_id=s.to_org_id AND (u.is_admin OR COALESCE(p.can_approve_invoices,false))) OR NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=s.to_org_id AND type='TC') THEN RAISE EXCEPTION 'Only the authorized hiring company can confirm this review' USING ERRCODE='42501'; END IF;
 IF s.state<>'pending' OR c.status IN ('withdrawn','rejected') OR EXISTS(SELECT 1 FROM public.co_crew_submissions WHERE co_id=s.co_id AND from_org_id=s.from_org_id AND version>s.version) OR EXISTS(SELECT 1 FROM public.change_order_collaborators WHERE co_id=s.co_id AND organization_id=s.from_org_id AND status<>'completed') OR s.entries_snapshot IS DISTINCT FROM public._crew_entries_snapshot(s.co_id,s.from_org_id) OR s.scope_snapshot IS DISTINCT FROM public._co_billing_snapshot(s.co_id,s.from_org_id) OR s.procurement_snapshot IS DISTINCT FROM public._co_procurement_snapshot(s.co_id) THEN RAISE EXCEPTION 'Pricing changed or was already reviewed. Refresh and ask the crew to send the latest version.'; END IF;
 IF jsonb_typeof(_decisions)<>'array' OR jsonb_array_length(_decisions)=0 THEN RAISE EXCEPTION 'Decide every pending entry'; END IF;
 SELECT array_agg(id ORDER BY id) INTO pending_ids FROM public.co_labor_entries WHERE co_id=s.co_id AND org_id=s.from_org_id AND entered_by_role='FC' AND NOT is_actual_cost AND crew_review_status='pending';
 SELECT array_agg((x->>'id')::uuid ORDER BY (x->>'id')::uuid) INTO ids FROM jsonb_array_elements(_decisions) x;
 IF ids IS DISTINCT FROM pending_ids THEN RAISE EXCEPTION 'Decide every pending entry exactly once'; END IF;
 -- Validate the entire batch before applying any decision. Transaction rollback covers all downstream triggers.
 FOR d IN SELECT value FROM jsonb_array_elements(_decisions) LOOP
  IF d->>'decision' IS NULL OR d->>'decision' NOT IN ('approved','rejected') OR (d->>'decision'='rejected' AND NULLIF(btrim(d->>'note'),'') IS NULL) THEN RAISE EXCEPTION 'Each rejection requires a reason'; END IF;
 END LOOP;
 PERFORM set_config('app.atomic_crew_review','on',true);
 FOR d IN SELECT value FROM jsonb_array_elements(_decisions) LOOP
  PERFORM public.review_fc_labor_entry((d->>'id')::uuid,d->>'decision',d->>'note');
 END LOOP;
 PERFORM set_config('app.atomic_crew_review','off',true);
 SELECT count(*),count(*) FILTER(WHERE crew_review_status='approved') INTO n,a FROM public.co_labor_entries WHERE co_id=s.co_id AND org_id=s.from_org_id AND entered_by_role='FC' AND NOT is_actual_cost;
 UPDATE public.co_crew_submissions SET state=CASE WHEN a=n THEN 'accepted' WHEN a=0 THEN 'returned' ELSE 'partial' END,reviewed_at=now(),reviewed_by=auth.uid() WHERE id=s.id;
 -- Only this exact submitted scope/procurement version can be reconciled. Other agreement records are untouched.
 UPDATE public.co_corrections SET approved_scope_snapshot=CASE WHEN a=n THEN s.scope_snapshot ELSE approved_scope_snapshot END,approved_version=CASE WHEN a=n THEN version ELSE approved_version END,state=CASE WHEN a=n THEN 'clean' ELSE 'needs_correction' END,decided_at=now(),decided_by=auth.uid()
 WHERE co_id=s.co_id AND from_org_id=s.from_org_id AND revision_id IS NULL AND state='pending' AND submitted_version=version AND scope_snapshot=s.scope_snapshot AND procurement_snapshot=s.procurement_snapshot;
 IF a<n THEN UPDATE public.change_order_collaborators SET status='active',updated_at=now() WHERE co_id=s.co_id AND organization_id=s.from_org_id AND status='completed'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.confirm_crew_pricing_review(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.confirm_crew_pricing_review(uuid,jsonb) TO authenticated;
-- No one-entry bypass for collaborator agreement reviews; continuous tickets use the same batch action.
DO $$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.review_fc_labor_entry(uuid,text,text)'::regprocedure) INTO f;
 f:=replace(f,'PERFORM set_config(''app.crew_labor_review'', ''on'', true);','IF EXISTS(SELECT 1 FROM public.change_order_collaborators WHERE co_id=_co.id AND organization_id=_entry.org_id) AND current_setting(''app.atomic_crew_review'',true) IS DISTINCT FROM ''on'' THEN RAISE EXCEPTION ''Confirm all decisions through the agreement review''; END IF;
  PERFORM set_config(''app.crew_labor_review'', ''on'', true);');
 EXECUTE f;
END $$;
-- Original upstream approval must not finish a separate crew correction.
CREATE OR REPLACE FUNCTION public.sync_order_correction_approval() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.status IN ('approved','contracted') AND OLD.status NOT IN ('approved','contracted') THEN
 UPDATE public.co_corrections SET approved_version=version,state='clean',decided_at=now(),approved_scope_snapshot=public._co_billing_snapshot(NEW.id,from_org_id)
 WHERE co_id=NEW.id AND revision_id IS NULL AND from_org_id=NEW.org_id AND NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=from_org_id AND type='FC');
 END IF;
 RETURN NULL;
END $$;
-- Crew revisions are sent and decided through the same agreement review, never a parallel general approval.
DO $$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.submit_co_correction(uuid,uuid)'::regprocedure) INTO f;
 f:=replace(f,'IF x.co_id IS NULL OR', 'IF EXISTS(SELECT 1 FROM public.change_order_collaborators WHERE co_id=_co_id AND organization_id=_from_org_id) THEN PERFORM public.complete_fc_change_order_input(_co_id); RETURN; END IF;
 IF x.co_id IS NULL OR');
 EXECUTE f;
 SELECT pg_get_functiondef('public.decide_co_correction(uuid,uuid,boolean)'::regprocedure) INTO f;
 f:=replace(f,'IF x.state<>''pending''', 'IF EXISTS(SELECT 1 FROM public.change_order_collaborators WHERE co_id=_co_id AND organization_id=_from_org_id) THEN RAISE EXCEPTION ''Use the crew agreement review to confirm item decisions''; END IF;
 IF x.state<>''pending''');
 f:=replace(f,'decided_at=now() WHERE','decided_at=now(),decided_by=auth.uid(),approved_scope_snapshot=CASE WHEN _approve THEN scope_snapshot ELSE approved_scope_snapshot END WHERE');
 EXECUTE f;
END $$;
CREATE FUNCTION public.log_co_correction_review_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a record; k text; company text;
BEGIN
 IF NEW.state IS NOT DISTINCT FROM OLD.state AND NEW.submitted_version IS NOT DISTINCT FROM OLD.submitted_version AND NEW.approved_version IS NOT DISTINCT FROM OLD.approved_version THEN RETURN NEW; END IF;
 IF NEW.state='pending' THEN k:='pending'; ELSIF NEW.state='clean' THEN k:='approved'; ELSIF OLD.state='pending' AND NEW.decided_at IS DISTINCT FROM OLD.decided_at THEN k:='rejected'; ELSE RETURN NEW; END IF;
 SELECT * INTO a FROM public._review_actor(COALESCE(NEW.decided_by,auth.uid()));
 SELECT name INTO company FROM public.organizations WHERE id=CASE WHEN k='pending' THEN NEW.from_org_id ELSE NEW.to_org_id END;
 INSERT INTO public.co_review_events(co_id,agreement,subject_label,decision,decided_by_user_id,decided_by_name,decided_by_org_name,party_org_ids,version,event_kind)
 VALUES(NEW.co_id,CASE WHEN EXISTS(SELECT 1 FROM public.organizations WHERE id=NEW.from_org_id AND type='FC') THEN 'crew' ELSE 'upstream' END,'Correction version '||NEW.version,k,COALESCE(NEW.decided_by,auth.uid()),CASE WHEN COALESCE(NEW.decided_by,auth.uid()) IS NULL THEN NULL ELSE a.actor_name END,company,array_remove(ARRAY[NEW.from_org_id,NEW.to_org_id],NULL),NEW.version,'correction');
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.log_co_correction_review_event() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER log_co_correction_review_event AFTER UPDATE ON public.co_corrections FOR EACH ROW EXECUTE FUNCTION public.log_co_correction_review_event();