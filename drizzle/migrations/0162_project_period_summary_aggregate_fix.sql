CREATE OR REPLACE FUNCTION public.get_project_period_summary(
  _project_id uuid,
  _start_date date,
  _end_date date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid;
  v_org_type text;
  v_company_name text;
  v_show_order_amounts boolean;
  v_field jsonb;
  v_site jsonb;
  v_orders jsonb;
  v_invoices jsonb;
  v_photos jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_see_project(_project_id) THEN
    RAISE EXCEPTION 'Not authorized' USING errcode = '42501';
  END IF;
  IF _start_date IS NULL OR _end_date IS NULL OR _start_date > _end_date THEN
    RAISE EXCEPTION 'Choose a valid date range' USING errcode = '22007';
  END IF;

  SELECT r.organization_id, o.type::text, o.name
  INTO v_org_id, v_org_type, v_company_name
  FROM public.user_org_roles r
  JOIN public.organizations o ON o.id = r.organization_id
  WHERE r.user_id = auth.uid()
    AND (
      r.organization_id = (SELECT p.organization_id FROM public.projects p WHERE p.id = _project_id)
      OR EXISTS (
        SELECT 1 FROM public.project_participants pp
        WHERE pp.project_id = _project_id
          AND pp.organization_id = r.organization_id
          AND pp.invite_status = 'ACCEPTED'
      )
    )
  ORDER BY r.created_at
  LIMIT 1;

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Your company is not attached to this project' USING errcode = '42501';
  END IF;
  v_show_order_amounts := v_org_type IN ('GC', 'TC');

  WITH
  own_reports AS (
    SELECT r.id AS report_id, r.report_date AS activity_date,
      r.crew_org_id, r.reviewer_org_id, true AS is_party
    FROM public.field_reports r
    WHERE r.project_id = _project_id
      AND r.report_date BETWEEN _start_date AND _end_date
      AND (public.user_in_org(auth.uid(), r.crew_org_id) OR public.user_in_org(auth.uid(), r.reviewer_org_id))
  ),
  released_reports AS (
    SELECT DISTINCT i.report_id, i.released_at::date AS activity_date,
      i.crew_org_id, i.reviewer_org_id, false AS is_party
    FROM public.field_report_items i
    WHERE i.project_id = _project_id
      AND i.status IN ('released', 'converted')
      AND i.released_at::date BETWEEN _start_date AND _end_date
      AND NOT (public.user_in_org(auth.uid(), i.crew_org_id) OR public.user_in_org(auth.uid(), i.reviewer_org_id))
  ),
  visible_reports AS (
    SELECT * FROM own_reports
    UNION
    SELECT rr.* FROM released_reports rr
    WHERE NOT EXISTS (SELECT 1 FROM own_reports own WHERE own.report_id = rr.report_id)
  ),
  visible_items AS (
    SELECT i.id, i.report_id, i.kind, i.description, i.location, i.quantity, i.unit,
      i.status, vr.activity_date, vr.crew_org_id
    FROM public.field_report_items i
    JOIN visible_reports vr ON vr.report_id = i.report_id
    WHERE vr.is_party OR i.status IN ('released', 'converted')
  ),
  company_rollup AS (
    SELECT vr.crew_org_id, COALESCE(o.name, 'Company') AS company_name,
      COUNT(DISTINCT vr.report_id) AS report_count,
      COUNT(DISTINCT vr.activity_date) AS active_days,
      COUNT(vi.id) AS update_count,
      COALESCE(SUM(CASE WHEN vi.kind = 'hours' THEN vi.quantity ELSE 0 END), 0) AS hours
    FROM visible_reports vr
    LEFT JOIN visible_items vi ON vi.report_id = vr.report_id AND vi.crew_org_id = vr.crew_org_id
    LEFT JOIN public.organizations o ON o.id = vr.crew_org_id
    GROUP BY vr.crew_org_id, o.name
  )
  SELECT jsonb_build_object(
    'report_count', (SELECT COUNT(*) FROM visible_reports),
    'reported_days', (SELECT COUNT(DISTINCT activity_date) FROM visible_reports),
    'hours', (SELECT COALESCE(SUM(CASE WHEN kind = 'hours' THEN quantity ELSE 0 END), 0) FROM visible_items),
    'update_count', (SELECT COUNT(*) FROM visible_items),
    'blocker_count', (SELECT COUNT(*) FROM visible_items WHERE kind = 'blocker'),
    'companies', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'org_id', crew_org_id, 'company_name', company_name, 'report_count', report_count,
        'active_days', active_days, 'update_count', update_count, 'hours', hours
      ) ORDER BY company_name) FROM company_rollup
    ), '[]'::jsonb),
    'work_items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', vi.id, 'report_id', vi.report_id, 'kind', vi.kind, 'description', vi.description,
        'location', vi.location, 'date', vi.activity_date, 'company_name', COALESCE(o.name, 'Company')
      ) ORDER BY vi.activity_date DESC, o.name, vi.id)
      FROM visible_items vi LEFT JOIN public.organizations o ON o.id = vi.crew_org_id
      WHERE vi.kind IN ('progress', 'extra_work')
    ), '[]'::jsonb),
    'blockers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', vi.id, 'report_id', vi.report_id, 'description', vi.description,
        'location', vi.location, 'date', vi.activity_date, 'status', vi.status,
        'company_name', COALESCE(o.name, 'Company')
      ) ORDER BY vi.activity_date DESC, vi.id)
      FROM visible_items vi LEFT JOIN public.organizations o ON o.id = vi.crew_org_id
      WHERE vi.kind = 'blocker'
    ), '[]'::jsonb),
    'materials', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', vi.id, 'report_id', vi.report_id, 'description', vi.description,
        'location', vi.location, 'quantity', vi.quantity, 'unit', vi.unit,
        'date', vi.activity_date, 'status', vi.status, 'company_name', COALESCE(o.name, 'Company')
      ) ORDER BY vi.activity_date DESC, vi.id)
      FROM visible_items vi LEFT JOIN public.organizations o ON o.id = vi.crew_org_id
      WHERE vi.kind = 'material'
    ), '[]'::jsonb)
  ) INTO v_field;

  WITH
  period_logs AS (
    SELECT * FROM public.daily_logs l
    WHERE l.project_id = _project_id AND l.log_date BETWEEN _start_date AND _end_date
  ),
  delay_rows AS (
    SELECT d.*, l.log_date FROM public.daily_log_delays d
    JOIN period_logs l ON l.id = d.log_id
  ),
  delay_rollup AS (
    SELECT COALESCE(NULLIF(btrim(cause), ''), 'Other') AS cause,
      SUM(hours_lost) AS hours, COUNT(*) AS entries
    FROM delay_rows GROUP BY COALESCE(NULLIF(btrim(cause), ''), 'Other')
  ),
  weather_rows AS (
    SELECT l.log_date, condition.value AS condition
    FROM period_logs l
    CROSS JOIN LATERAL jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(l.weather_data -> 'conditions') = 'array'
        THEN l.weather_data -> 'conditions' ELSE '[]'::jsonb END
    ) AS condition(value)
  ),
  weather_rollup AS (
    SELECT condition, COUNT(*) AS days FROM weather_rows GROUP BY condition
  ),
  safety_rows AS (
    SELECT l.log_date, incident.value AS incident
    FROM period_logs l
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(l.safety_incidents) = 'array'
        THEN l.safety_incidents ELSE '[]'::jsonb END
    ) AS incident(value)
  ),
  manpower_days AS (
    SELECT l.id, l.log_date, SUM(m.headcount) AS headcount
    FROM period_logs l JOIN public.daily_log_manpower m ON m.log_id = l.id
    GROUP BY l.id, l.log_date
  )
  SELECT jsonb_build_object(
    'site_note_days', (SELECT COUNT(*) FROM period_logs),
    'delay_hours', (SELECT COALESCE(SUM(hours_lost), 0) FROM delay_rows),
    'safety_incident_count', (SELECT COUNT(*) FROM safety_rows),
    'delivery_count', (SELECT COUNT(*) FROM public.daily_log_deliveries d JOIN period_logs l ON l.id = d.log_id),
    'average_headcount', (SELECT COALESCE(AVG(headcount), 0) FROM manpower_days),
    'weather', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('condition', condition, 'days', days) ORDER BY days DESC, condition)
      FROM weather_rollup
    ), '[]'::jsonb),
    'delays', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('cause', cause, 'hours', hours, 'entries', entries) ORDER BY hours DESC, cause)
      FROM delay_rollup
    ), '[]'::jsonb),
    'safety_incidents', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'date', log_date, 'type', COALESCE(incident ->> 'type', 'Incident'),
        'notes', incident ->> 'notes'
      ) ORDER BY log_date DESC) FROM safety_rows
    ), '[]'::jsonb),
    'deliveries', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', d.id, 'date', l.log_date, 'status', d.status, 'notes', d.notes,
        'po_number', po.po_number
      ) ORDER BY l.log_date DESC, d.id)
      FROM public.daily_log_deliveries d JOIN period_logs l ON l.id = d.log_id
      LEFT JOIN public.purchase_orders po ON po.id = d.po_id
    ), '[]'::jsonb),
    'notes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('date', log_date, 'notes', notes) ORDER BY log_date DESC)
      FROM period_logs WHERE NULLIF(btrim(notes), '') IS NOT NULL
    ), '[]'::jsonb)
  ) INTO v_site;

  WITH period_orders AS (
    SELECT c.*,
      GREATEST(c.created_at, COALESCE(c.submitted_at, c.created_at),
        COALESCE(c.approved_at, c.created_at), COALESCE(c.completed_at, c.created_at)) AS activity_at
    FROM public.change_orders c
    WHERE c.project_id = _project_id AND (
      c.created_at::date BETWEEN _start_date AND _end_date
      OR c.submitted_at::date BETWEEN _start_date AND _end_date
      OR c.approved_at::date BETWEEN _start_date AND _end_date
      OR c.completed_at::date BETWEEN _start_date AND _end_date
    )
  )
  SELECT jsonb_build_object(
    'created_count', (SELECT COUNT(*) FROM period_orders WHERE created_at::date BETWEEN _start_date AND _end_date),
    'submitted_count', (SELECT COUNT(*) FROM period_orders WHERE submitted_at::date BETWEEN _start_date AND _end_date),
    'approved_count', (SELECT COUNT(*) FROM period_orders WHERE approved_at::date BETWEEN _start_date AND _end_date),
    'completed_count', (SELECT COUNT(*) FROM period_orders WHERE completed_at::date BETWEEN _start_date AND _end_date),
    'approved_value', CASE WHEN v_show_order_amounts THEN (
      SELECT COALESCE(SUM(COALESCE(approved_amount, tc_submitted_price, 0)), 0)
      FROM period_orders WHERE approved_at::date BETWEEN _start_date AND _end_date
    ) ELSE NULL END,
    'orders', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id, 'number', c.co_number, 'title', c.title, 'status', c.status,
        'document_type', c.document_type, 'pricing_type', c.pricing_type,
        'activity_date', c.activity_at::date,
        'value', CASE WHEN v_show_order_amounts THEN COALESCE(c.approved_amount, c.tc_submitted_price) ELSE NULL END,
        'counterparty', COALESCE(other_org.name, 'Company')
      ) ORDER BY c.activity_at DESC, c.id)
      FROM period_orders c
      LEFT JOIN public.organizations other_org ON other_org.id = CASE
        WHEN c.org_id = v_org_id THEN c.assigned_to_org_id ELSE c.org_id END
    ), '[]'::jsonb)
  ) INTO v_orders;

  WITH
  invoice_base AS (
    SELECT i.*, c.from_org_id, c.to_org_id,
      po.pricing_owner_org_id, s.organization_id AS supplier_org_id, s.name AS supplier_name
    FROM public.invoices i
    LEFT JOIN public.project_contracts c ON c.id = i.contract_id
    LEFT JOIN public.purchase_orders po ON po.id = i.po_id
    LEFT JOIN public.suppliers s ON s.id = po.supplier_id
    WHERE i.project_id = _project_id AND (
      i.submitted_at::date BETWEEN _start_date AND _end_date
      OR i.approved_at::date BETWEEN _start_date AND _end_date
      OR i.paid_at::date BETWEEN _start_date AND _end_date
    )
  ),
  directed_invoices AS (
    SELECT ib.*, CASE
      WHEN ib.from_org_id = v_org_id THEN 'Sent'
      WHEN ib.to_org_id = v_org_id THEN 'Received'
      WHEN ib.supplier_org_id = v_org_id THEN 'Sent'
      WHEN ib.pricing_owner_org_id = v_org_id THEN 'Received'
      ELSE NULL END AS direction
    FROM invoice_base ib
  ),
  visible_invoices AS (
    SELECT * FROM directed_invoices WHERE direction IS NOT NULL
  )
  SELECT jsonb_build_object(
    'sent_count', (SELECT COUNT(*) FROM visible_invoices WHERE direction = 'Sent' AND status NOT IN ('DRAFT', 'VOIDED') AND submitted_at::date BETWEEN _start_date AND _end_date),
    'sent_total', (SELECT COALESCE(SUM(total_amount), 0) FROM visible_invoices WHERE direction = 'Sent' AND status NOT IN ('DRAFT', 'VOIDED') AND submitted_at::date BETWEEN _start_date AND _end_date),
    'received_count', (SELECT COUNT(*) FROM visible_invoices WHERE direction = 'Received' AND status NOT IN ('DRAFT', 'VOIDED') AND submitted_at::date BETWEEN _start_date AND _end_date),
    'received_total', (SELECT COALESCE(SUM(total_amount), 0) FROM visible_invoices WHERE direction = 'Received' AND status NOT IN ('DRAFT', 'VOIDED') AND submitted_at::date BETWEEN _start_date AND _end_date),
    'payments_received', (SELECT COALESCE(SUM(total_amount), 0) FROM visible_invoices WHERE direction = 'Sent' AND status = 'PAID' AND paid_at::date BETWEEN _start_date AND _end_date),
    'payments_made', (SELECT COALESCE(SUM(total_amount), 0) FROM visible_invoices WHERE direction = 'Received' AND status = 'PAID' AND paid_at::date BETWEEN _start_date AND _end_date),
    'invoices', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', vi.id, 'number', vi.invoice_number, 'status', vi.status, 'direction', vi.direction,
        'total', vi.total_amount, 'activity_date', GREATEST(vi.submitted_at, vi.approved_at, vi.paid_at)::date,
        'counterparty', COALESCE(org.name, vi.supplier_name, 'Company')
      ) ORDER BY GREATEST(vi.submitted_at, vi.approved_at, vi.paid_at) DESC, vi.id)
      FROM visible_invoices vi
      LEFT JOIN public.organizations org ON org.id = CASE
        WHEN vi.contract_id IS NOT NULL THEN CASE WHEN vi.direction = 'Sent' THEN vi.to_org_id ELSE vi.from_org_id END
        WHEN vi.direction = 'Sent' THEN vi.pricing_owner_org_id ELSE NULL END
    ), '[]'::jsonb)
  ) INTO v_invoices;

  WITH
  own_reports AS (
    SELECT r.id AS report_id, r.report_date AS activity_date, r.crew_org_id
    FROM public.field_reports r
    WHERE r.project_id = _project_id AND r.report_date BETWEEN _start_date AND _end_date
      AND (public.user_in_org(auth.uid(), r.crew_org_id) OR public.user_in_org(auth.uid(), r.reviewer_org_id))
  ),
  released_reports AS (
    SELECT DISTINCT i.report_id, i.released_at::date AS activity_date, i.crew_org_id
    FROM public.field_report_items i
    WHERE i.project_id = _project_id AND i.status IN ('released', 'converted')
      AND i.released_at::date BETWEEN _start_date AND _end_date
      AND NOT (public.user_in_org(auth.uid(), i.crew_org_id) OR public.user_in_org(auth.uid(), i.reviewer_org_id))
  ),
  visible_reports AS (
    SELECT * FROM own_reports UNION
    SELECT rr.* FROM released_reports rr WHERE NOT EXISTS (SELECT 1 FROM own_reports own WHERE own.report_id = rr.report_id)
  ),
  all_photos AS (
    SELECT p.id, 'field_report'::text AS source, p.storage_path, p.caption, NULL::text AS tag,
      vr.activity_date, p.created_at, COALESCE(o.name, 'Company') AS company_name
    FROM public.field_report_photos p JOIN visible_reports vr ON vr.report_id = p.report_id
    LEFT JOIN public.organizations o ON o.id = vr.crew_org_id
    UNION ALL
    SELECT p.id, 'site_notes'::text, p.storage_path, p.caption, p.tag,
      l.log_date, p.created_at, 'Site notes'::text
    FROM public.daily_log_photos p JOIN public.daily_logs l ON l.id = p.log_id
    WHERE l.project_id = _project_id AND l.log_date BETWEEN _start_date AND _end_date
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', id, 'source', source, 'storage_path', storage_path, 'caption', caption,
    'tag', tag, 'date', activity_date, 'company_name', company_name
  ) ORDER BY activity_date DESC, created_at DESC, id), '[]'::jsonb)
  INTO v_photos FROM all_photos;

  RETURN jsonb_build_object(
    'range', jsonb_build_object('start', _start_date, 'end', _end_date),
    'viewer', jsonb_build_object(
      'org_id', v_org_id, 'org_type', v_org_type, 'company_name', v_company_name,
      'show_order_amounts', v_show_order_amounts
    ),
    'field', v_field,
    'site', v_site,
    'orders', v_orders,
    'invoices', v_invoices,
    'photos', v_photos
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_project_period_summary(uuid, date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_project_period_summary(uuid, date, date) TO authenticated;

COMMENT ON FUNCTION public.get_project_period_summary(uuid, date, date) IS
  'Read-only project period report. Security-invoker source reads preserve RLS; order amounts are returned only to GC/TC viewers.';