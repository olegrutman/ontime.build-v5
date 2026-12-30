DROP FUNCTION IF EXISTS public.list_billable_change_orders(uuid, uuid);
DROP FUNCTION IF EXISTS public.get_wo_billing_status(uuid, uuid, uuid[], text);

-- What one company may bill for an order under its own agreement (a crew never inherits the upstream price).
CREATE OR REPLACE FUNCTION public._co_issuer_billable_total(p_co_id uuid, p_org_id uuid)
RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT CASE WHEN (SELECT o.type FROM public.organizations o WHERE o.id = p_org_id) = 'FC' THEN
      COALESCE((SELECT SUM(le.line_total) FROM public.co_labor_entries le
        JOIN public.co_line_items li ON li.id = le.co_line_item_id
        WHERE le.co_id = co.id AND le.org_id = p_org_id
          AND le.entered_by_role = 'FC'
          AND COALESCE(le.is_actual_cost, false) = false
          AND (li.approval_status = 'approved' OR (co.pricing_type = 'tm' AND le.crew_review_status = 'approved'))
          AND (
            co.pricing_type <> 'tm'
            OR le.crew_review_status = 'approved'
            OR (le.crew_review_status IS NULL AND co.status IN ('approved','contracted'))
          )), 0)
      + CASE WHEN co.status IN ('approved','contracted') AND co.approved_at IS NOT NULL THEN
          COALESCE((SELECT SUM(m.billed_amount) FROM public.co_material_items m
            WHERE m.co_id = co.id AND m.org_id = p_org_id), 0)
          + COALESCE((SELECT SUM(e.billed_amount) FROM public.co_equipment_items e
            WHERE e.co_id = co.id AND e.org_id = p_org_id), 0)
        ELSE 0 END
    ELSE public.co_grand_total(co.id) END
  FROM public.change_orders co WHERE co.id = p_co_id;
$fn$;
REVOKE ALL ON FUNCTION public._co_issuer_billable_total(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._co_issuer_billable_total(uuid, uuid) TO service_role;

-- The single rule for which invoice amounts count against which order.
-- Lines tagged with an order count for that order. Amounts on an invoice that names orders but carries no
-- tag (older invoices, schedule-billed orders, invoices saved without lines) are shared between the orders
-- it names that have no tagged line on it, in proportion to each order's billable value.
-- Tax never counts. Rejected and voided invoices never count. Drafts are reported apart from issued invoices.
CREATE OR REPLACE FUNCTION public._wo_invoice_attribution(p_project_id uuid, p_org_id uuid, p_direction text, p_exclude_invoice_id uuid)
RETURNS TABLE(co_id uuid, invoice_id uuid, is_draft boolean, amount numeric, legacy boolean, entry_ids uuid[])
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  WITH inv AS (
    SELECT i.id, i.status, i.co_ids, i.subtotal, pc.from_org_id
    FROM public.invoices i
    JOIN public.project_contracts pc ON pc.id = i.contract_id
    WHERE i.project_id = p_project_id
      AND pc.project_id = p_project_id
      AND CASE WHEN p_direction = 'issued' THEN pc.from_org_id = p_org_id ELSE pc.to_org_id = p_org_id END
      AND i.status NOT IN ('REJECTED','VOID','VOIDED')
      AND (p_exclude_invoice_id IS NULL OR i.id <> p_exclude_invoice_id)
  ), tagged AS (
    SELECT ili.source_co_id AS co_id, inv.id AS invoice_id, (inv.status = 'DRAFT') AS is_draft,
      CASE WHEN COALESCE(ili.description, '') ~* '^\s*(sales\s+)?tax(\s|\(|$)' THEN 0 ELSE COALESCE(ili.current_billed, 0) END::numeric AS amount,
      false AS legacy,
      COALESCE(ili.source_entry_ids, ARRAY[]::uuid[]) AS entry_ids
    FROM public.invoice_line_items ili
    JOIN inv ON inv.id = ili.invoice_id
    WHERE ili.source_co_id IS NOT NULL
  ), pool AS (
    SELECT inv.id, inv.status, inv.from_org_id, inv.co_ids,
      CASE WHEN NOT EXISTS (SELECT 1 FROM public.invoice_line_items l WHERE l.invoice_id = inv.id)
        THEN COALESCE(inv.subtotal, 0)
        ELSE COALESCE((SELECT SUM(l.current_billed) FROM public.invoice_line_items l
          WHERE l.invoice_id = inv.id AND l.source_co_id IS NULL
            AND COALESCE(l.description, '') !~* '^\s*(sales\s+)?tax(\s|\(|$)'), 0)
      END::numeric AS amount
    FROM inv
    WHERE COALESCE(array_length(inv.co_ids, 1), 0) > 0
  ), targets AS (
    SELECT pool.id AS invoice_id, pool.status, pool.amount, co.id AS co_id,
      GREATEST(COALESCE(public._co_issuer_billable_total(co.id, pool.from_org_id), 0), 0) AS weight
    FROM pool
    JOIN public.change_orders co ON co.id::text = ANY(pool.co_ids)
    WHERE pool.amount > 0
      AND NOT EXISTS (SELECT 1 FROM tagged t WHERE t.invoice_id = pool.id AND t.co_id = co.id)
  ), spread AS (
    SELECT t.co_id, t.invoice_id, (t.status = 'DRAFT') AS is_draft,
      CASE WHEN SUM(t.weight) OVER w > 0 THEN t.amount * t.weight / SUM(t.weight) OVER w
           ELSE t.amount / COUNT(*) OVER w END::numeric AS amount,
      true AS legacy,
      ARRAY[]::uuid[] AS entry_ids
    FROM targets t
    WINDOW w AS (PARTITION BY t.invoice_id)
  )
  SELECT tagged.co_id, tagged.invoice_id, tagged.is_draft, tagged.amount, tagged.legacy, tagged.entry_ids FROM tagged
  UNION ALL
  SELECT spread.co_id, spread.invoice_id, spread.is_draft, spread.amount, spread.legacy, spread.entry_ids FROM spread;
$fn$;
REVOKE ALL ON FUNCTION public._wo_invoice_attribution(uuid, uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._wo_invoice_attribution(uuid, uuid, text, uuid) TO service_role;

CREATE FUNCTION public.get_wo_billing_status(p_project_id uuid, p_org_id uuid, p_co_ids uuid[], p_direction text DEFAULT 'issued'::text, p_exclude_invoice_id uuid DEFAULT NULL)
RETURNS TABLE(co_id uuid, billed numeric, draft numeric, entry_ids uuid[], legacy_fully_billed boolean, legacy_billed numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL OR NOT public.user_in_org(auth.uid(), p_org_id) OR NOT public.can_see_project(p_project_id) THEN
    RAISE EXCEPTION 'Not authorized' USING errcode = '42501';
  END IF;
  IF p_direction NOT IN ('issued','received') THEN RAISE EXCEPTION 'Invalid billing direction'; END IF;

  RETURN QUERY
  WITH requested AS (
    SELECT DISTINCT unnest(COALESCE(p_co_ids, ARRAY[]::uuid[])) AS rid
  ), a AS (
    SELECT x.co_id AS aid, x.is_draft, x.amount, x.legacy, x.entry_ids AS eids
    FROM public._wo_invoice_attribution(p_project_id, p_org_id, p_direction, p_exclude_invoice_id) x
    WHERE x.co_id = ANY(COALESCE(p_co_ids, ARRAY[]::uuid[]))
  ), totals AS (
    SELECT a.aid,
      ROUND(COALESCE(SUM(a.amount) FILTER (WHERE NOT a.is_draft), 0), 2) AS issued_amt,
      ROUND(COALESCE(SUM(a.amount) FILTER (WHERE a.is_draft), 0), 2) AS draft_amt,
      ROUND(COALESCE(SUM(a.amount) FILTER (WHERE a.legacy AND NOT a.is_draft), 0), 2) AS legacy_amt,
      COALESCE(bool_or(a.legacy AND NOT a.is_draft), false) AS has_legacy
    FROM a GROUP BY a.aid
  ), entries AS (
    SELECT a.aid, array_agg(DISTINCT e.entry_id) AS ids
    FROM a CROSS JOIN LATERAL unnest(a.eids) AS e(entry_id)
    GROUP BY a.aid
  )
  SELECT r.rid,
    COALESCE(t.issued_amt, 0)::numeric,
    COALESCE(t.draft_amt, 0)::numeric,
    COALESCE(en.ids, ARRAY[]::uuid[]),
    COALESCE(t.has_legacy, false),
    COALESCE(t.legacy_amt, 0)::numeric
  FROM requested r
  LEFT JOIN totals t ON t.aid = r.rid
  LEFT JOIN entries en ON en.aid = r.rid;
END;
$fn$;
REVOKE ALL ON FUNCTION public.get_wo_billing_status(uuid, uuid, uuid[], text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_wo_billing_status(uuid, uuid, uuid[], text, uuid) TO authenticated, service_role;

CREATE FUNCTION public.list_billable_change_orders(p_project_id uuid, p_from_org_id uuid, p_exclude_invoice_id uuid DEFAULT NULL)
RETURNS TABLE(co_id uuid, co_number text, title text, description text, contract_id uuid, contract_sum numeric, from_org_name text, to_org_id uuid, to_org_name text, to_role text, grand_total numeric, already_billed numeric, remaining numeric, billed numeric, draft numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
#variable_conflict use_column
DECLARE v_org_type public.org_type;
BEGIN
  IF NOT public.can_see_project(p_project_id) THEN RAISE EXCEPTION 'Not authorized' USING errcode = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_org_roles uor WHERE uor.user_id = auth.uid() AND uor.organization_id = p_from_org_id) THEN
    RAISE EXCEPTION 'Not authorized' USING errcode = '42501';
  END IF;
  SELECT o.type INTO v_org_type FROM public.organizations o WHERE o.id = p_from_org_id;
  RETURN QUERY
  WITH cos AS (
    SELECT co.id, co.co_number AS num, co.title AS ttl, co.reason_note AS descr,
      public._co_issuer_billable_total(co.id, p_from_org_id) AS total,
      CASE WHEN v_org_type = 'FC' THEN
        COALESCE(
          (SELECT pc.id FROM public.project_contracts pc WHERE pc.project_id = co.project_id AND pc.from_org_id = p_from_org_id
             AND pc.to_org_id IN (co.assigned_to_org_id, co.org_id) ORDER BY pc.created_at LIMIT 1),
          (SELECT pc.id FROM public.project_contracts pc WHERE pc.project_id = co.project_id AND pc.from_org_id = p_from_org_id
             ORDER BY pc.created_at LIMIT 1))
      ELSE public._co_target_contract_id(co.project_id, co.org_id, co.assigned_to_org_id) END AS cid
    FROM public.change_orders co
    WHERE co.project_id = p_project_id
      AND (co.org_id = p_from_org_id OR co.assigned_to_org_id = p_from_org_id OR co.originating_org_id = p_from_org_id
        OR EXISTS (SELECT 1 FROM public.change_order_collaborators cc WHERE cc.co_id = co.id AND cc.organization_id = p_from_org_id))
      AND (
        (co.status IN ('approved','contracted') AND co.approved_at IS NOT NULL)
        OR (v_org_type = 'FC' AND co.pricing_type = 'tm'
          AND EXISTS (
            SELECT 1 FROM public.co_labor_entries approved_le
            WHERE approved_le.co_id = co.id AND approved_le.org_id = p_from_org_id
              AND approved_le.entered_by_role = 'FC'
              AND COALESCE(approved_le.is_actual_cost, false) = false
              AND approved_le.crew_review_status = 'approved'
          ))
      )
  ),
  bal AS (
    SELECT a.co_id AS aid,
      ROUND(COALESCE(SUM(a.amount) FILTER (WHERE NOT a.is_draft), 0), 2) AS issued_amt,
      ROUND(COALESCE(SUM(a.amount) FILTER (WHERE a.is_draft), 0), 2) AS draft_amt
    FROM public._wo_invoice_attribution(p_project_id, p_from_org_id, 'issued', p_exclude_invoice_id) a
    GROUP BY a.co_id
  )
  SELECT cos.id, cos.num, cos.ttl, cos.descr, cos.cid,
    COALESCE(pc.contract_sum, 0)::numeric, fo.name, pc.to_org_id, o.name, pc.to_role,
    COALESCE(cos.total, 0)::numeric,
    (COALESCE(bal.issued_amt, 0) + COALESCE(bal.draft_amt, 0))::numeric,
    GREATEST(COALESCE(cos.total, 0) - COALESCE(bal.issued_amt, 0) - COALESCE(bal.draft_amt, 0), 0)::numeric,
    COALESCE(bal.issued_amt, 0)::numeric,
    COALESCE(bal.draft_amt, 0)::numeric
  FROM cos
  LEFT JOIN public.project_contracts pc ON pc.id = cos.cid
  LEFT JOIN public.organizations o ON o.id = pc.to_org_id
  LEFT JOIN public.organizations fo ON fo.id = pc.from_org_id
  LEFT JOIN bal ON bal.aid = cos.id
  WHERE cos.cid IS NOT NULL AND COALESCE(cos.total, 0) > 0
  ORDER BY cos.num NULLS LAST;
END;
$fn$;
REVOKE ALL ON FUNCTION public.list_billable_change_orders(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_billable_change_orders(uuid, uuid, uuid) TO authenticated, service_role;