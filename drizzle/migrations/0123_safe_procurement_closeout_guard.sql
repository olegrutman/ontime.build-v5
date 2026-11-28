CREATE OR REPLACE FUNCTION public.block_closed_tm_entries() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c record;
BEGIN
 IF TG_TABLE_NAME='co_labor_entries' THEN
  IF COALESCE((to_jsonb(NEW)->>'is_actual_cost')::boolean,false) THEN RETURN NEW; END IF;
 END IF;
 SELECT pricing_type,completed_at INTO c FROM public.change_orders WHERE id=NEW.co_id;
 IF c.pricing_type IN ('tm','nte') AND c.completed_at IS NOT NULL THEN RAISE EXCEPTION 'This order is closed out. No more billable hours, materials or equipment can be added.' USING ERRCODE='check_violation'; END IF;
 RETURN NEW;
END $$;