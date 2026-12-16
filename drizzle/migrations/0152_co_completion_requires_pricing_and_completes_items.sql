CREATE OR REPLACE FUNCTION public.complete_co_order(_co_id uuid, _completed_on date DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  c public.change_orders;
  actor_role text;
  billing_role text;
  done_on date;
  item_stamp timestamptz;
  prev_skip text;
  newly_completed integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to complete this order.' USING errcode = '42501'; END IF;
  SELECT * INTO c FROM public.change_orders WHERE id = _co_id FOR UPDATE;
  IF c.id IS NULL THEN RAISE EXCEPTION 'Order not found.'; END IF;
  IF c.status = 'withdrawn' THEN RAISE EXCEPTION 'A withdrawn order cannot be changed.'; END IF;
  IF c.pricing_type <> 'fixed' AND c.status <> 'approved' THEN
    RAISE EXCEPTION 'Only an approved running order can be closed out.';
  END IF;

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
  IF actor_role IS NULL THEN RAISE EXCEPTION 'Only a company on this order can complete it.' USING errcode = '42501'; END IF;
  IF c.completion_acknowledged_at IS NOT NULL OR c.status = 'contracted' THEN
    RAISE EXCEPTION 'Completion was already acknowledged, so the order can no longer change.';
  END IF;
  IF c.completed_at IS NOT NULL THEN RETURN; END IF;

  done_on := COALESCE(_completed_on, CURRENT_DATE);
  IF done_on > CURRENT_DATE + 1 THEN RAISE EXCEPTION 'The completion date cannot be in the future.'; END IF;
  item_stamp := CASE WHEN done_on >= CURRENT_DATE THEN now()
                     ELSE (done_on + time '12:00') AT TIME ZONE 'UTC' END;
  billing_role := CASE WHEN actor_role = 'FC' THEN 'FC' ELSE 'TC' END;

  IF NOT EXISTS (
    SELECT 1 FROM public.co_line_items li
    WHERE li.co_id = c.id AND li.approval_status <> 'rejected'
  ) OR EXISTS (
    SELECT 1 FROM public.co_line_items li
    WHERE li.co_id = c.id AND li.approval_status <> 'rejected'
      AND NOT EXISTS (
        SELECT 1 FROM public.co_labor_entries e
        WHERE e.co_line_item_id = li.id
          AND e.entered_by_role = billing_role
          AND NOT e.is_actual_cost
          AND e.line_total IS NOT NULL
          AND e.line_total::text NOT IN ('NaN', 'Infinity', '-Infinity')
          AND e.line_total <> 0
      )
  ) THEN
    RAISE EXCEPTION 'Add a price to every active scope item before completing the entire order.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.co_material_items m
    WHERE m.co_id = c.id
      AND m.added_by_role <> 'GC'
      AND (billing_role <> 'FC' OR m.added_by_role = 'FC')
      AND (m.billed_amount IS NULL OR m.billed_amount::text IN ('NaN', 'Infinity', '-Infinity') OR m.billed_amount = 0)
  ) OR EXISTS (
    SELECT 1 FROM public.co_equipment_items e
    WHERE e.co_id = c.id
      AND e.added_by_role <> 'GC'
      AND (billing_role <> 'FC' OR e.added_by_role = 'FC')
      AND (e.billed_amount IS NULL OR e.billed_amount::text IN ('NaN', 'Infinity', '-Infinity') OR e.billed_amount = 0)
  ) THEN
    RAISE EXCEPTION 'Add a price to every billable material and equipment row before completing the entire order.';
  END IF;

  prev_skip := current_setting('app.skip_co_correction', true);
  PERFORM set_config('app.skip_co_correction', 'on', true);
  PERFORM set_config('app.co_item_completion', 'on', true);

  UPDATE public.co_line_items li
  SET completed_at = item_stamp,
      completed_by_user_id = auth.uid()
  WHERE li.co_id = c.id
    AND li.approval_status <> 'rejected'
    AND li.completed_at IS NULL;
  GET DIAGNOSTICS newly_completed = ROW_COUNT;

  UPDATE public.change_orders
  SET completed_at = now(),
      work_started_at = CASE WHEN pricing_type = 'fixed' THEN COALESCE(work_started_at, now()) ELSE work_started_at END,
      work_completed_on = CASE WHEN pricing_type = 'fixed' THEN done_on ELSE work_completed_on END,
      work_progress_checked_at = CASE WHEN pricing_type = 'fixed' THEN now() ELSE work_progress_checked_at END
  WHERE id = c.id;

  PERFORM set_config('app.co_item_completion', 'off', true);
  PERFORM set_config('app.skip_co_correction', COALESCE(prev_skip, 'off'), true);

  INSERT INTO public.co_activity (co_id, project_id, actor_user_id, actor_role, action, detail)
  VALUES (
    c.id, c.project_id, auth.uid(), actor_role, 'marked_completed',
    'Completed on ' || to_char(done_on, 'Mon FMDD, YYYY') || ' · ' || newly_completed || ' unfinished item' || CASE WHEN newly_completed = 1 THEN '' ELSE 's' END || ' completed with the order'
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_co_order(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_co_order(uuid, date) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_co_item_completion(_item_id uuid, _completed boolean, _completed_on date DEFAULT NULL)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  li public.co_line_items;
  c public.change_orders;
  actor_role text;
  billing_role text;
  stamp timestamptz;
  prev_skip text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to update this item.' USING errcode = '42501'; END IF;
  IF _completed IS NULL THEN RAISE EXCEPTION 'Choose completed or not completed.'; END IF;
  SELECT * INTO li FROM public.co_line_items WHERE id = _item_id FOR UPDATE;
  IF li.id IS NULL THEN RAISE EXCEPTION 'Item not found.'; END IF;
  SELECT * INTO c FROM public.change_orders WHERE id = li.co_id FOR UPDATE;
  IF c.id IS NULL OR NOT public.can_see_project(c.project_id) THEN
    RAISE EXCEPTION 'Only a company on this order can update its items.' USING errcode = '42501';
  END IF;

  SELECT o.type::text INTO actor_role
  FROM public.user_org_roles u
  JOIN public.organizations o ON o.id = u.organization_id
  WHERE u.user_id = auth.uid()
    AND (
      u.organization_id = c.org_id
      OR ((c.status <> 'draft' OR COALESCE(c.draft_shared_with_next, false))
          AND u.organization_id IN (c.assigned_to_org_id, c.originating_org_id))
      OR EXISTS (
        SELECT 1 FROM public.change_order_collaborators k
        WHERE k.co_id = c.id AND k.status IN ('active','completed') AND k.organization_id = u.organization_id
      )
    )
  LIMIT 1;
  IF actor_role IS NULL THEN
    RAISE EXCEPTION 'Only a company on this order can update its items.' USING errcode = '42501';
  END IF;

  IF c.status = 'withdrawn' THEN RAISE EXCEPTION 'A withdrawn order cannot be changed.'; END IF;

  IF _completed THEN
    IF li.approval_status = 'rejected' THEN RAISE EXCEPTION 'A rejected item cannot be marked completed.'; END IF;
    IF li.completed_at IS NOT NULL THEN RETURN li.completed_at; END IF;
    billing_role := CASE WHEN actor_role = 'FC' THEN 'FC' ELSE 'TC' END;
    IF NOT EXISTS (
      SELECT 1 FROM public.co_labor_entries e
      WHERE e.co_line_item_id = li.id
        AND e.entered_by_role = billing_role
        AND NOT e.is_actual_cost
        AND e.line_total IS NOT NULL
        AND e.line_total::text NOT IN ('NaN', 'Infinity', '-Infinity')
        AND e.line_total <> 0
    ) THEN
      RAISE EXCEPTION 'Add a price to this item before marking it completed.';
    END IF;
    IF _completed_on IS NOT NULL AND _completed_on > CURRENT_DATE + 1 THEN
      RAISE EXCEPTION 'The completion date cannot be in the future.';
    END IF;
    stamp := CASE WHEN _completed_on IS NULL OR _completed_on >= CURRENT_DATE THEN now()
                  ELSE (_completed_on + time '12:00') AT TIME ZONE 'UTC' END;
  ELSE
    IF li.completed_at IS NULL THEN RETURN NULL; END IF;
    IF c.completion_acknowledged_at IS NOT NULL OR c.status = 'contracted' THEN
      RAISE EXCEPTION 'Completion of this order was already acknowledged, so its items can no longer be reopened.';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.invoice_line_items ili
      JOIN public.invoices inv ON inv.id = ili.invoice_id
      WHERE inv.status IN ('DRAFT','SUBMITTED','APPROVED','PAID')
        AND ili.source_co_id = c.id
        AND (
          ili.source_entry_id IN (SELECT e.id FROM public.co_labor_entries e WHERE e.co_line_item_id = li.id)
          OR ili.source_entry_ids && ARRAY(SELECT e.id FROM public.co_labor_entries e WHERE e.co_line_item_id = li.id)
        )
    ) THEN
      RAISE EXCEPTION 'This item is already on an invoice, so it cannot be reopened. Remove it from the invoice first.';
    END IF;
    stamp := NULL;
  END IF;

  prev_skip := current_setting('app.skip_co_correction', true);
  PERFORM set_config('app.skip_co_correction', 'on', true);
  PERFORM set_config('app.co_item_completion', 'on', true);
  UPDATE public.co_line_items
     SET completed_at = stamp,
         completed_by_user_id = CASE WHEN _completed THEN auth.uid() ELSE NULL END
   WHERE id = li.id;
  PERFORM set_config('app.co_item_completion', 'off', true);
  PERFORM set_config('app.skip_co_correction', COALESCE(prev_skip, 'off'), true);

  INSERT INTO public.co_activity (co_id, project_id, actor_user_id, actor_role, action, detail)
  VALUES (c.id, c.project_id, auth.uid(), actor_role,
          CASE WHEN _completed THEN 'item_completed' ELSE 'item_reopened' END, li.item_name);
  RETURN stamp;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_co_item_completion(uuid, boolean, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_co_item_completion(uuid, boolean, date) TO authenticated, service_role;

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
  IF actor_role IS NULL THEN RAISE EXCEPTION 'Only a company on this order can update its work progress.' USING errcode = '42501'; END IF;

  IF c.completion_acknowledged_at IS NOT NULL OR c.status = 'contracted' THEN
    RAISE EXCEPTION 'Completion was already acknowledged, so the work status can no longer change.';
  END IF;

  IF _status = 'completed' THEN
    PERFORM public.complete_co_order(_co_id, _completed_on);
    RETURN;
  END IF;

  prev := CASE WHEN c.completed_at IS NOT NULL THEN 'completed'
               WHEN c.work_started_at IS NOT NULL THEN 'in_progress'
               ELSE 'not_started' END;

  PERFORM set_config('app.skip_co_correction', 'on', true);
  UPDATE public.change_orders SET
    work_started_at = CASE WHEN _status = 'not_started' THEN NULL ELSE COALESCE(work_started_at, now()) END,
    completed_at = NULL,
    work_completed_on = NULL,
    work_progress_checked_at = now()
  WHERE id = _co_id;

  IF prev IS DISTINCT FROM _status THEN
    INSERT INTO public.co_activity (co_id, project_id, actor_user_id, actor_role, action, detail)
    VALUES (
      c.id, c.project_id, auth.uid(), actor_role,
      CASE _status WHEN 'in_progress' THEN 'work_in_progress' ELSE 'work_not_started' END,
      NULL
    );
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_co_work_progress(uuid, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_co_work_progress(uuid, text, date) TO authenticated, service_role;