CREATE OR REPLACE FUNCTION public.change_co_pricing_type(_co_id uuid, _to_type text, _nte_cap numeric DEFAULT NULL::numeric, _reason text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE c public.change_orders; my_org uuid; other_org uuid; blk text; on_desk boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF _to_type NOT IN ('fixed','tm','nte') THEN RAISE EXCEPTION 'Unknown pricing type'; END IF;
  SELECT * INTO c FROM public.change_orders WHERE id=_co_id FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Order not found'; END IF;
  SELECT organization_id INTO my_org FROM public.user_org_roles WHERE user_id=auth.uid() AND organization_id=c.org_id LIMIT 1;
  IF my_org IS NULL THEN
    -- A crew-started order still on its hirer's desk: the subcontractor prices it for the next company up.
    IF c.created_by_role='FC' AND c.status='submitted' AND c.assigned_to_org_id IS NOT NULL
       AND (c.originating_org_id IS NULL OR c.originating_org_id=c.org_id)
       AND public.user_in_org(auth.uid(), c.assigned_to_org_id)
       AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id=c.assigned_to_org_id AND o.type='TC') THEN
      my_org := c.assigned_to_org_id; on_desk := true;
    ELSE
      RAISE EXCEPTION 'Only the company that created this order, or the company pricing it before it is sent on, can change its pricing type';
    END IF;
  END IF;
  IF c.pricing_type=_to_type AND (_to_type<>'nte' OR c.nte_cap IS NOT DISTINCT FROM _nte_cap) THEN RAISE EXCEPTION 'The order already uses this pricing type'; END IF;
  IF _to_type='nte' AND (_nte_cap IS NULL OR _nte_cap<=0) THEN RAISE EXCEPTION 'Enter a Not-to-exceed ceiling greater than zero'; END IF;
  blk := public._co_pricing_change_block(c);
  IF blk IS NOT NULL THEN RAISE EXCEPTION 'Pricing type can''t be changed: %', blk; END IF;

  IF on_desk AND EXISTS (SELECT 1 FROM public.co_pricing_type_requests WHERE co_id=c.id AND status='pending') THEN
    RAISE EXCEPTION 'Decide the pricing type change that is waiting for your approval first';
  END IF;

  IF on_desk OR c.status NOT IN ('submitted','approved','contracted') THEN
    PERFORM set_config('app.skip_co_correction','on',true);
    UPDATE public.change_orders SET pricing_type=_to_type,
      nte_cap=CASE WHEN _to_type='nte' THEN _nte_cap ELSE nte_cap END, updated_at=now() WHERE id=c.id;
    PERFORM set_config('app.skip_co_correction','off',true);
    INSERT INTO public.co_activity(co_id, project_id, actor_user_id, actor_role, action, detail)
      SELECT c.id, c.project_id, auth.uid(), CASE WHEN on_desk THEN 'TC' ELSE COALESCE(c.created_by_role,'TC') END, 'pricing_type_changed', c.pricing_type||' → '||_to_type
      WHERE EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='co_activity' AND column_name='detail');
    IF on_desk THEN
      INSERT INTO public.notifications(recipient_org_id,type,title,body,entity_type,entity_id,action_url,created_by)
      VALUES (c.org_id,'CHANGE_SUBMITTED','Pricing type changed',COALESCE(c.co_number,'Order'),'change_order',c.id,'/project/'||c.project_id||'/change-orders/'||c.id,auth.uid());
    END IF;
    RETURN 'applied';
  END IF;

  other_org := COALESCE(NULLIF(c.assigned_to_org_id, c.org_id), NULL);
  IF other_org IS NULL THEN RAISE EXCEPTION 'No other company is assigned to approve this change'; END IF;
  IF EXISTS (SELECT 1 FROM public.co_pricing_type_requests WHERE co_id=c.id AND status='pending') THEN
    RAISE EXCEPTION 'A pricing type change is already waiting for approval';
  END IF;
  INSERT INTO public.co_pricing_type_requests(co_id,project_id,from_org_id,to_org_id,from_type,to_type,nte_cap,reason,requested_by)
  VALUES (c.id,c.project_id,my_org,other_org,c.pricing_type,_to_type,CASE WHEN _to_type='nte' THEN _nte_cap END,NULLIF(trim(_reason),''),auth.uid());
  INSERT INTO public.notifications(recipient_org_id,type,title,body,entity_type,entity_id,action_url,created_by)
  VALUES (other_org,'CHANGE_SUBMITTED','Pricing type change requested',COALESCE(c.co_number,'Order'),'change_order',c.id,'/project/'||c.project_id||'/change-orders/'||c.id,auth.uid());
  RETURN 'requested';
END $function$;