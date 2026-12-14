ALTER TABLE public.change_orders
  ADD COLUMN IF NOT EXISTS work_start_date date,
  ADD COLUMN IF NOT EXISTS estimated_finish_date date;

CREATE OR REPLACE FUNCTION public.set_co_work_dates(_co_id uuid, _start date, _finish date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE c public.change_orders;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to change work dates.'; END IF;
  SELECT * INTO c FROM public.change_orders WHERE id = _co_id;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Order not found.'; END IF;
  IF c.status = 'withdrawn' THEN RAISE EXCEPTION 'A withdrawn order cannot be changed.'; END IF;
  IF NOT (
    public.user_in_org(auth.uid(), c.org_id)
    OR (c.assigned_to_org_id IS NOT NULL AND public.user_in_org(auth.uid(), c.assigned_to_org_id))
    OR EXISTS (
      SELECT 1 FROM public.change_order_collaborators k
      WHERE k.co_id = c.id AND k.status <> 'rejected' AND public.user_in_org(auth.uid(), k.organization_id)
    )
  ) THEN RAISE EXCEPTION 'Only a company on this order can change its work dates.'; END IF;
  IF _start IS NOT NULL AND _finish IS NOT NULL AND _finish < _start THEN
    RAISE EXCEPTION 'The estimated finish cannot be before the start date.';
  END IF;
  -- Scheduling dates are not a pricing or scope correction.
  PERFORM set_config('app.skip_co_correction', 'on', true);
  UPDATE public.change_orders
     SET work_start_date = _start, estimated_finish_date = _finish
   WHERE id = _co_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_co_work_dates(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_co_work_dates(uuid, date, date) TO authenticated, service_role;