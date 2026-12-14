ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'NTE_WARNING_95';

ALTER TABLE public.change_orders
  ADD COLUMN IF NOT EXISTS nte_alert_level smallint,
  ADD COLUMN IF NOT EXISTS nte_alert_cap numeric;

COMMENT ON COLUMN public.change_orders.nte_alert_level IS 'Highest Not-to-exceed usage warning (80, 95, 100) already sent for nte_alert_cap.';

CREATE OR REPLACE FUNCTION public.report_nte_usage(_co_id uuid, _used numeric)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  c public.change_orders;
  v_pct numeric;
  v_level integer;
  v_sent integer;
  v_type text;
  v_title text;
  v_body text;
  v_label text;
  v_org uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorized' USING errcode = '42501'; END IF;
  SELECT * INTO c FROM public.change_orders WHERE id = _co_id FOR UPDATE;
  IF c.id IS NULL
     OR NOT (public.user_in_org(auth.uid(), c.org_id)
             OR (c.assigned_to_org_id IS NOT NULL AND public.user_in_org(auth.uid(), c.assigned_to_org_id))) THEN
    RAISE EXCEPTION 'Change order not found' USING errcode = '42501';
  END IF;
  IF c.pricing_type <> 'nte' OR c.nte_cap IS NULL OR c.nte_cap <= 0
     OR c.status IN ('withdrawn', 'rejected') OR _used IS NULL OR _used < 0 THEN
    RETURN 0;
  END IF;

  v_pct := _used / c.nte_cap * 100;
  v_level := CASE WHEN v_pct >= 100 THEN 100 WHEN v_pct >= 95 THEN 95 WHEN v_pct >= 80 THEN 80 ELSE 0 END;
  -- A changed maximum starts the warnings again.
  v_sent := CASE WHEN c.nte_alert_cap IS NOT DISTINCT FROM c.nte_cap THEN COALESCE(c.nte_alert_level, 0) ELSE 0 END;
  IF v_level <= v_sent THEN RETURN 0; END IF;

  v_label := COALESCE(NULLIF(c.title, ''), c.co_number, CASE WHEN c.document_type = 'WO' THEN 'Work order' ELSE 'Change order' END);
  IF v_level = 100 THEN
    v_type := 'NTE_BLOCKED_100';
    v_title := 'Not-to-exceed maximum reached';
    v_body := v_label || ' has reached its approved maximum. New billable entries are locked until an increase is approved.';
  ELSIF v_level = 95 THEN
    v_type := 'NTE_WARNING_95';
    v_title := '95% of the Not-to-exceed maximum used';
    v_body := v_label || ' has used 95% of its approved maximum. Request or approve an increase before more work is logged.';
  ELSE
    v_type := 'NTE_WARNING_80';
    v_title := '80% of the Not-to-exceed maximum used';
    v_body := v_label || ' has used 80% of its approved maximum.';
  END IF;

  FOR v_org IN SELECT DISTINCT x FROM unnest(ARRAY[c.org_id, c.assigned_to_org_id]) x WHERE x IS NOT NULL LOOP
    INSERT INTO public.notifications (recipient_user_id, recipient_org_id, type, title, body, entity_type, entity_id, action_url, is_read)
    VALUES (NULL, v_org, v_type::public.notification_type, v_title, v_body, 'change_order', c.id,
            '/project/' || c.project_id || '/change-orders/' || c.id, false);
  END LOOP;

  PERFORM set_config('app.skip_co_correction', 'on', true);
  UPDATE public.change_orders SET nte_alert_level = v_level, nte_alert_cap = c.nte_cap WHERE id = c.id;
  RETURN v_level;
END;
$function$;

REVOKE ALL ON FUNCTION public.report_nte_usage(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_nte_usage(uuid, numeric) TO authenticated;