CREATE OR REPLACE FUNCTION public.approve_phone_order_atomic(
  _co_id uuid,
  _pass_to_owner boolean DEFAULT NULL,
  _owner_markup_percent numeric DEFAULT NULL,
  _not_passed_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public
AS $$
DECLARE
  c public.change_orders;
  v_count integer;
  v_decisions jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authorized' USING errcode = '42501';
  END IF;
  SELECT * INTO c FROM public.change_orders WHERE id = _co_id FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.user_org_roles r
    JOIN public.organizations o ON o.id = r.organization_id
    WHERE r.user_id = auth.uid() AND r.organization_id = c.assigned_to_org_id AND o.type = 'GC'
  ) OR NOT public.can_see_project(c.project_id) THEN
    RAISE EXCEPTION 'Only the assigned General Contractor can approve this order' USING errcode = '42501';
  END IF;
  IF c.status = 'submitted' THEN
    SELECT count(*), jsonb_agg(jsonb_build_object('id', id, 'decision', 'approved'))
      FILTER (WHERE COALESCE(approval_status, 'pending') = 'pending')
    INTO v_count, v_decisions FROM public.co_line_items WHERE co_id = _co_id;
    IF v_count > 1 AND v_decisions IS NOT NULL THEN
      PERFORM public.review_co_line_items(_co_id, v_decisions);
    END IF;
  END IF;
  -- One function call is one transaction. Any finalization failure also rolls
  -- back every item decision and its history written above.
  RETURN public.approve_change_order_atomic(
    _co_id => _co_id, _pass_to_owner => _pass_to_owner,
    _owner_markup_percent => _owner_markup_percent, _not_passed_reason => _not_passed_reason
  );
END;
$$;
REVOKE ALL ON FUNCTION public.approve_phone_order_atomic(uuid,boolean,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_phone_order_atomic(uuid,boolean,numeric,text) TO authenticated;
COMMENT ON FUNCTION public.approve_phone_order_atomic(uuid,boolean,numeric,text) IS 'Phone approve-all: preserves reviewer permissions and atomically saves pending item decisions with final approval.';