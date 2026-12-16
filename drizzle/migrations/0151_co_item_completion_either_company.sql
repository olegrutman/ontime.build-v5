CREATE OR REPLACE FUNCTION public.set_co_item_completion(_item_id uuid, _completed boolean, _completed_on date DEFAULT NULL)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  li public.co_line_items;
  c public.change_orders;
  actor_role text;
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

  -- Either company on the order: the one doing the work or the one receiving it.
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

  -- Work completion is not a pricing or scope correction.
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
$$;

REVOKE ALL ON FUNCTION public.set_co_item_completion(uuid, boolean, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_co_item_completion(uuid, boolean, date) TO authenticated, service_role;

-- The older action follows the same rule.
CREATE OR REPLACE FUNCTION public.complete_co_item(_item_id uuid)
RETURNS timestamptz
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $$ SELECT public.set_co_item_completion(_item_id, true, NULL) $$;