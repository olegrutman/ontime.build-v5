ALTER TABLE public.co_corrections ADD COLUMN IF NOT EXISTS change_kind text NOT NULL DEFAULT 'revision' CHECK (change_kind IN ('update','revision'));
ALTER TABLE public.co_crew_submissions ADD COLUMN IF NOT EXISTS change_kind text CHECK (change_kind IS NULL OR change_kind IN ('update','revision'));
COMMENT ON COLUMN public.co_corrections.change_kind IS 'update = new dated entries on a running (T&M/NTE) order; revision = a deliberate change to scope, rate or agreed price';
COMMENT ON COLUMN public.co_crew_submissions.change_kind IS 'NULL for the original pricing and for versions sent before update tracking; otherwise update or revision';

-- Record what kind of change raised the flag. A revision is never downgraded until it is accepted.
DO $$
DECLARE f text;
  marker text := ' INSERT INTO public.co_corrections(co_id,from_org_id,to_org_id,project_id,changed_by) VALUES(cid,oid,recipient,c.project_id,auth.uid()) ON CONFLICT(co_id,from_org_id) DO UPDATE SET version=co_corrections.version+1,state=''needs_correction'',changed_at=now(),changed_by=auth.uid(),to_org_id=EXCLUDED.to_org_id;';
BEGIN
  SELECT pg_get_functiondef('public.track_co_correction()'::regprocedure) INTO f;
  IF position(marker in f) = 0 THEN RAISE EXCEPTION 'insert marker not found'; END IF;
  f := replace(f, marker,
    ' INSERT INTO public.co_corrections(co_id,from_org_id,to_org_id,project_id,changed_by,change_kind) VALUES(cid,oid,recipient,c.project_id,auth.uid(),CASE WHEN c.pricing_type IN (''tm'',''nte'') AND TG_OP=''INSERT'' AND TG_TABLE_NAME IN (''co_labor_entries'',''co_material_items'',''co_equipment_items'') THEN ''update'' ELSE ''revision'' END) ON CONFLICT(co_id,from_org_id) DO UPDATE SET version=co_corrections.version+1,state=''needs_correction'',changed_at=now(),changed_by=auth.uid(),to_org_id=EXCLUDED.to_org_id,change_kind=CASE WHEN co_corrections.version>co_corrections.approved_version AND co_corrections.change_kind=''revision'' THEN ''revision'' ELSE EXCLUDED.change_kind END;');
  EXECUTE f;
END $$;

-- Each later crew pricing version remembers whether it was an update or a revision.
CREATE OR REPLACE FUNCTION public._stamp_crew_submission_kind()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
 IF NEW.version>1 AND NEW.change_kind IS NULL THEN
   SELECT x.change_kind INTO NEW.change_kind FROM public.co_corrections x WHERE x.co_id=NEW.co_id AND x.from_org_id=NEW.from_org_id AND x.version>x.approved_version;
   NEW.change_kind:=COALESCE(NEW.change_kind,'revision');
 END IF;
 RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS stamp_crew_submission_kind ON public.co_crew_submissions;
CREATE TRIGGER stamp_crew_submission_kind BEFORE INSERT ON public.co_crew_submissions FOR EACH ROW EXECUTE FUNCTION public._stamp_crew_submission_kind();

CREATE OR REPLACE FUNCTION public.submit_co_correction(_co_id uuid, _from_org_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE c public.change_orders; x public.co_corrections; rid uuid; v integer; is_update boolean;
BEGIN
 SELECT * INTO c FROM public.change_orders WHERE id=_co_id FOR UPDATE;
 SELECT * INTO x FROM public.co_corrections WHERE co_id=_co_id AND from_org_id=_from_org_id FOR UPDATE;
 IF auth.uid() IS NULL OR NOT public.can_see_project(c.project_id) OR NOT EXISTS(SELECT 1 FROM public.user_org_roles u LEFT JOIN public.member_permissions p ON p.user_org_role_id=u.id WHERE u.user_id=auth.uid() AND u.organization_id=_from_org_id AND (u.is_admin OR COALESCE(p.can_create_work_orders,false))) THEN RAISE EXCEPTION 'Not authorized'; END IF;
 IF EXISTS(SELECT 1 FROM public.change_order_collaborators WHERE co_id=_co_id AND organization_id=_from_org_id) THEN PERFORM public.complete_fc_change_order_input(_co_id); RETURN; END IF;
 IF x.co_id IS NULL OR x.version<=x.approved_version OR x.state='pending' OR c.status IN ('withdrawn','rejected') OR x.to_org_id IS NULL THEN RAISE EXCEPTION 'No correction ready to submit'; END IF;
 IF c.kept_internal AND c.status IN ('draft','shared','work_in_progress','closed_for_pricing') THEN RAISE EXCEPTION 'Internal order edits do not require upstream correction approval'; END IF;
 is_update:=x.change_kind='update' AND c.pricing_type IN ('tm','nte');
 IF x.revision_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.co_price_revisions WHERE id=x.revision_id AND status='pending') THEN UPDATE public.co_corrections SET state='pending',submitted_version=version WHERE co_id=x.co_id AND from_org_id=x.from_org_id; UPDATE public.co_price_revisions SET status='rejected',decided_by=auth.uid(),decided_at=now() WHERE id=x.revision_id; END IF;
 IF c.org_id=x.from_org_id AND c.status IN ('approved','contracted') AND EXISTS(SELECT 1 FROM public.organizations WHERE id=x.from_org_id AND type='TC') THEN SELECT id INTO rid FROM public.submit_co_price_revision(c.id);
 ELSE INSERT INTO public.notifications(recipient_org_id,type,title,body,entity_type,entity_id,action_url,created_by,event_key) VALUES(x.to_org_id,'CHANGE_SUBMITTED',CASE WHEN is_update THEN 'Updated pricing to review' ELSE 'Order correction needs approval' END,COALESCE(c.co_number,'Order')||CASE WHEN is_update THEN ': new daily entries were added to the running total' ELSE ': modified scope or billing needs your review' END,'change_order',c.id,'/project/'||c.project_id||'/change-orders/'||c.id,auth.uid(),'co-correction:'||c.id||':'||x.from_org_id||':'||x.version) ON CONFLICT DO NOTHING; END IF;
 -- A crew that created the order has no input request to complete, so sending again must hand its hiring company a current version to review.
 IF c.created_by_role='FC' AND c.org_id=x.from_org_id AND c.submitted_at IS NOT NULL
    AND EXISTS(SELECT 1 FROM public.organizations WHERE id=x.from_org_id AND type='FC')
    AND EXISTS(SELECT 1 FROM public.organizations WHERE id=c.assigned_to_org_id AND type='TC')
    AND public._crew_entries_snapshot(c.id,x.from_org_id)<>'[]'::jsonb THEN
   IF NOT EXISTS(SELECT 1 FROM public.co_labor_entries WHERE co_id=c.id AND org_id=x.from_org_id AND entered_by_role='FC' AND NOT is_actual_cost AND crew_review_status='pending') THEN
     PERFORM set_config('app.crew_labor_review','on',true);
     UPDATE public.co_labor_entries SET crew_review_status='pending',crew_reviewed_at=NULL,crew_reviewed_by_user_id=NULL,crew_rejection_note=NULL WHERE co_id=c.id AND org_id=x.from_org_id AND entered_by_role='FC' AND NOT is_actual_cost;
   END IF;
   SELECT COALESCE(max(version),0)+1 INTO v FROM public.co_crew_submissions WHERE co_id=c.id AND from_org_id=x.from_org_id;
   INSERT INTO public.co_crew_submissions(co_id,from_org_id,to_org_id,version,entries_snapshot,scope_snapshot,procurement_snapshot,submitted_by)
   VALUES(c.id,x.from_org_id,c.assigned_to_org_id,v,public._crew_entries_snapshot(c.id,x.from_org_id),public._co_billing_snapshot(c.id,x.from_org_id),public._co_procurement_snapshot(c.id),auth.uid());
   UPDATE public.co_corrections SET procurement_snapshot=COALESCE(procurement_snapshot,public._co_procurement_snapshot(c.id)) WHERE co_id=x.co_id AND from_org_id=x.from_org_id;
 END IF;
 UPDATE public.co_corrections SET state='pending',submitted_version=version,submitted_at=now(),revision_id=rid,scope_snapshot=COALESCE((SELECT jsonb_agg(jsonb_build_object('item',li.item_name,'description',li.description,'qty',li.qty,'unit',li.unit,'amount',COALESCE((SELECT sum(e.line_total) FROM public.co_labor_entries e WHERE e.co_line_item_id=li.id AND e.org_id=x.from_org_id AND NOT e.is_actual_cost),0)) ORDER BY li.sort_order) FROM public.co_line_items li WHERE li.co_id=c.id),'[]'::jsonb) WHERE co_id=x.co_id AND from_org_id=x.from_org_id;
END; $function$;

-- The open change that came from a single new daily entry on a running order is an update, not a revision.
UPDATE public.co_corrections x SET change_kind='update'
FROM public.change_orders co
WHERE co.id=x.co_id AND co.pricing_type IN ('tm','nte') AND x.version>x.approved_version
  AND x.version=COALESCE(x.submitted_version,x.approved_version)+1
  AND (EXISTS(SELECT 1 FROM public.co_labor_entries e WHERE e.co_id=x.co_id AND e.org_id=x.from_org_id AND NOT e.is_actual_cost AND e.created_at=x.changed_at)
    OR EXISTS(SELECT 1 FROM public.co_material_items m WHERE m.co_id=x.co_id AND m.created_at=x.changed_at)
    OR EXISTS(SELECT 1 FROM public.co_equipment_items q WHERE q.co_id=x.co_id AND q.created_at=x.changed_at));