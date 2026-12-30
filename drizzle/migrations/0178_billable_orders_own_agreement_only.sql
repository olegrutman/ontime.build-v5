CREATE OR REPLACE FUNCTION public.list_billable_change_orders(p_project_id uuid, p_from_org_id uuid, p_exclude_invoice_id uuid DEFAULT NULL)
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
  JOIN public.project_contracts pc ON pc.id = cos.cid AND pc.from_org_id = p_from_org_id
  LEFT JOIN public.organizations o ON o.id = pc.to_org_id
  LEFT JOIN public.organizations fo ON fo.id = pc.from_org_id
  LEFT JOIN bal ON bal.aid = cos.id
  WHERE COALESCE(cos.total, 0) > 0
  ORDER BY cos.num NULLS LAST;
END;
$fn$;