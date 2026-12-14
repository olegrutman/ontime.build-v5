ALTER TABLE public.change_orders
  ADD COLUMN IF NOT EXISTS work_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS work_completed_on date,
  ADD COLUMN IF NOT EXISTS work_progress_checked_at timestamptz;

COMMENT ON COLUMN public.change_orders.work_started_at IS 'Fixed-price orders: when the work was first reported as in progress.';
COMMENT ON COLUMN public.change_orders.work_completed_on IS 'Fixed-price orders: completion date confirmed by a company on the order.';
COMMENT ON COLUMN public.change_orders.work_progress_checked_at IS 'Fixed-price orders: last time someone answered the work-completed question.';

CREATE OR REPLACE FUNCTION public.set_co_work_progress(_co_id uuid, _status text, _completed_on date DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  c public.change_orders;
  actor_role text;
  prev text;
  done_on date;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to update work progress.'; END IF;
  IF _status IS NULL OR _status NOT IN ('not_started','in_progress','completed') THEN
    RAISE EXCEPTION 'Choose Not started, In progress or Completed.';
  END IF;
  SELECT * INTO c FROM public.change_orders WHERE id = _co_id FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Order not found.'; END IF;
  IF c.pricing_type <> 'fixed' THEN
    RAISE EXCEPTION 'Only fixed-price orders track work this way. T&M and Not-to-exceed orders follow their daily entries.';
  END IF;
  IF c.status = 'withdrawn' THEN RAISE EXCEPTION 'A withdrawn order cannot be changed.'; END IF;

  SELECT o.type::text INTO actor_role
  FROM public.user_org_roles u
  JOIN public.organizations o ON o.id = u.organization_id
  WHERE u.user_id = auth.uid()
    AND (
      u.organization_id = c.org_id
      OR u.organization_id = c.assigned_to_org_id
      OR EXISTS (
        SELECT 1 FROM public.change_order_collaborators k
        WHERE k.co_id = c.id AND k.status <> 'rejected' AND k.organization_id = u.organization_id
      )
    )
  LIMIT 1;
  IF actor_role IS NULL THEN RAISE EXCEPTION 'Only a company on this order can update its work progress.'; END IF;

  IF c.completion_acknowledged_at IS NOT NULL OR c.status = 'contracted' THEN
    RAISE EXCEPTION 'Completion was already acknowledged, so the work status can no longer change.';
  END IF;

  prev := CASE WHEN c.completed_at IS NOT NULL THEN 'completed'
               WHEN c.work_started_at IS NOT NULL THEN 'in_progress'
               ELSE 'not_started' END;

  IF _status = 'completed' THEN
    done_on := COALESCE(_completed_on, c.work_completed_on, CURRENT_DATE);
    IF done_on > CURRENT_DATE + 1 THEN RAISE EXCEPTION 'The completion date cannot be in the future.'; END IF;
  END IF;

  -- Work progress is not a pricing or scope correction.
  PERFORM set_config('app.skip_co_correction', 'on', true);
  UPDATE public.change_orders SET
    work_started_at = CASE WHEN _status = 'not_started' THEN NULL ELSE COALESCE(work_started_at, now()) END,
    completed_at = CASE WHEN _status = 'completed' THEN COALESCE(completed_at, now()) ELSE NULL END,
    work_completed_on = CASE WHEN _status = 'completed' THEN done_on ELSE NULL END,
    work_progress_checked_at = now()
  WHERE id = _co_id;

  IF prev IS DISTINCT FROM _status THEN
    INSERT INTO public.co_activity (co_id, project_id, actor_user_id, actor_role, action, detail)
    VALUES (
      c.id, c.project_id, auth.uid(), actor_role,
      CASE _status WHEN 'completed' THEN 'marked_completed' WHEN 'in_progress' THEN 'work_in_progress' ELSE 'work_not_started' END,
      CASE WHEN _status = 'completed' THEN 'Completed on ' || to_char(done_on, 'Mon FMDD, YYYY') ELSE NULL END
    );
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_co_work_progress(uuid, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_co_work_progress(uuid, text, date) TO authenticated, service_role;