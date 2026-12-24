CREATE OR REPLACE FUNCTION public.apply_accepted_co_price_revision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE c public.change_orders; old_total numeric; new_total numeric; contract_id uuid;
BEGIN
 IF OLD.status <> 'pending' OR NEW.status <> 'approved' THEN RETURN NEW; END IF;
 SELECT * INTO c FROM public.change_orders WHERE id=NEW.co_id FOR UPDATE;
 IF auth.uid() IS NULL OR NEW.decided_by IS DISTINCT FROM auth.uid() OR NOT public.can_see_project(c.project_id) THEN RAISE EXCEPTION 'Not authorized'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.user_org_roles u JOIN public.organizations o ON o.id=u.organization_id LEFT JOIN public.member_permissions p ON p.user_org_role_id=u.id WHERE u.user_id=auth.uid() AND u.organization_id=NEW.to_org_id AND o.type='GC' AND (u.is_admin OR COALESCE(p.can_approve_invoices,false))) THEN RAISE EXCEPTION 'Only the assigned contractor may decide this revision'; END IF;
 IF c.status NOT IN ('approved','contracted') OR c.assigned_to_org_id IS DISTINCT FROM NEW.to_org_id OR c.org_id IS DISTINCT FROM NEW.from_org_id OR COALESCE(c.tc_submitted_price,0)<>NEW.previous_price THEN RAISE EXCEPTION 'Order changed since this revision was submitted'; END IF;
 IF EXISTS (SELECT 1 FROM public.co_line_items WHERE co_id=c.id AND approval_status='rejected') THEN RAISE EXCEPTION 'A partially approved order needs item-level price corrections before revision'; END IF;
 IF c.pricing_type='nte' AND c.nte_cap>0 AND NEW.proposed_total>c.nte_cap THEN RAISE EXCEPTION 'Revision exceeds not-to-exceed cap'; END IF;
 old_total:=c.approved_amount;
 IF old_total IS NULL THEN
   IF c.use_fc_pricing_base THEN
     old_total:=public.co_proposed_total(c.id);
   ELSE
     old_total:=COALESCE(NEW.previous_price,0);
   END IF;
 END IF;
 contract_id:=public._co_target_contract_id(c.project_id,c.org_id,c.assigned_to_org_id);
 IF contract_id IS NULL THEN RAISE EXCEPTION 'No contract found for this order'; END IF;
 new_total:=NEW.proposed_total;
 UPDATE public.change_orders SET tc_submitted_price=NEW.proposed_price,approved_amount=new_total,updated_at=now() WHERE id=c.id;
 UPDATE public.project_contracts SET contract_sum=COALESCE(contract_sum,0)+(new_total-old_total),co_approved_sum=COALESCE(co_approved_sum,0)+(new_total-old_total),updated_at=now() WHERE id=contract_id;
 RETURN NEW;
END;
$function$;