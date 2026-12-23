CREATE OR REPLACE FUNCTION public.get_company_yearly_report_with_baselines(_org_id uuid, _start_date date, _end_date date, _project_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$
DECLARE report jsonb; kind text; enriched jsonb;
BEGIN
 report := public.get_company_yearly_report(_org_id,_start_date,_end_date,_project_id);
 kind := report->>'organization_type';
 WITH jobs AS (
 SELECT (r->>'id')::uuid id, r,
  (kind IN ('GC','TC','FC') AND EXISTS(SELECT 1 FROM public.projects p WHERE p.id=(r->>'id')::uuid AND (p.contract_mode='tm' OR p.project_type ~* 'remodel'))) is_wo
 FROM jsonb_array_elements(report->'projects') r
 ), contracts AS (
 SELECT c.*, coalesce(c.original_contract_sum,CASE WHEN c.contract_sum IS NOT NULL THEN greatest(c.contract_sum-coalesce(c.co_approved_sum,0),0) END) base_value
 FROM public.project_contracts c JOIN jobs j ON j.id=c.project_id
 WHERE c.status IN ('Active','Accepted','ACTIVE','ACCEPTED')
 AND (c.from_org_id=_org_id OR c.to_org_id=_org_id)
 ), baselines AS (
 SELECT j.id,j.r,j.is_wo,
 CASE WHEN kind='GC' THEN (SELECT c.base_value FROM contracts c WHERE c.project_id=j.id AND c.from_role='Owner' AND c.to_org_id=_org_id ORDER BY c.created_at,c.id LIMIT 1)
 WHEN kind='SUPPLIER' THEN NULL
 ELSE (SELECT CASE WHEN count(*)=count(c.base_value) THEN sum(c.base_value) END FROM contracts c WHERE c.project_id=j.id AND c.from_org_id=_org_id) END contract_value,
 (SELECT CASE WHEN count(*)=count(c.base_value) THEN sum(c.base_value) END FROM contracts c WHERE c.project_id=j.id AND c.to_org_id=_org_id AND c.from_org_id IS NOT NULL AND c.from_org_id<>_org_id AND c.from_role<>'Owner') contract_cost,
 (SELECT c.material_responsibility FROM contracts c WHERE c.project_id=j.id AND c.from_role<>'Owner' AND c.material_responsibility IS NOT NULL ORDER BY c.created_at,c.id LIMIT 1) fallback_materials
 FROM jobs j
 ), orders AS (
 -- Approved work in remodel / T&M projects where this company is a party.
 SELECT co.id,co.project_id,co.org_id,co.assigned_to_org_id,co.created_by_role,co.approved_amount,co.tc_submitted_price,co.gc_budget,co.passed_to_owner,
  coalesce(co.co_material_responsible_override,co.materials_responsible,b.fallback_materials,'TC') mat_resp,
  coalesce(co.co_equipment_responsible_override,co.equipment_responsible,'TC') eq_resp,
  -- The company whose billable rows price the order: the viewer itself, or for a General Contractor the other party.
  CASE WHEN kind='GC' THEN CASE WHEN co.org_id=_org_id THEN co.assigned_to_org_id ELSE co.org_id END ELSE _org_id END scoped_org
 FROM public.change_orders co JOIN baselines b ON b.id=co.project_id AND b.is_wo
 WHERE co.status IN ('approved','contracted','completed')
 AND (co.org_id=_org_id OR co.assigned_to_org_id=_org_id
  OR (kind='FC' AND (co.originating_org_id=_org_id OR EXISTS(SELECT 1 FROM public.co_labor_entries l WHERE l.co_id=co.id AND l.org_id=_org_id))))
 ), labor AS (
 SELECT o.id,
  coalesce(sum(l.line_total) FILTER (WHERE l.org_id=o.scoped_org AND NOT coalesce(l.is_actual_cost,false) AND l.scope_ok),0) labor_revenue,
  coalesce(sum(l.line_total) FILTER (WHERE l.org_id=o.scoped_org AND coalesce(l.is_actual_cost,false)),0) own_labor,
  coalesce(sum(l.line_total) FILTER (WHERE l.entered_by_role='FC' AND NOT coalesce(l.is_actual_cost,false) AND l.org_id<>o.scoped_org AND l.scope_ok AND NOT l.imported),0) subcontract
 FROM orders o LEFT JOIN LATERAL (
  SELECT e.org_id,e.line_total,e.is_actual_cost,e.entered_by_role,
   (o.approved_amount IS NULL OR li.approval_status IS DISTINCT FROM 'rejected') scope_ok,
   EXISTS(SELECT 1 FROM public.co_labor_entries a WHERE a.co_id=o.id AND a.org_id=o.scoped_org AND a.is_actual_cost AND e.id=ANY(a.source_fc_entry_ids)) imported
  FROM public.co_labor_entries e LEFT JOIN public.co_line_items li ON li.id=e.co_line_item_id WHERE e.co_id=o.id
 ) l ON true GROUP BY o.id
 ), per_order AS (
 SELECT o.project_id,
  CASE WHEN kind='GC' THEN CASE WHEN o.passed_to_owner IS FALSE THEN 0 ELSE coalesce(o.gc_budget,0) END
   WHEN (o.org_id=_org_id OR (o.created_by_role IS DISTINCT FROM 'FC' AND o.assigned_to_org_id=_org_id)) AND o.approved_amount IS NOT NULL THEN o.approved_amount
   ELSE lab.labor_revenue + m.scoped_billed + q.scoped_billed END revenue,
  CASE WHEN kind='GC' THEN coalesce(o.approved_amount,nullif(lab.labor_revenue + m.scoped_billed + q.scoped_billed,0),o.tc_submitted_price,0) + m.own_cost + q.own_cost
   ELSE lab.own_labor + lab.subcontract + m.scoped_cost + q.scoped_cost END cost
 FROM orders o JOIN labor lab ON lab.id=o.id
 CROSS JOIN LATERAL (SELECT
   CASE WHEN o.mat_resp='GC' THEN 0 ELSE coalesce(sum(x.billed_amount) FILTER (WHERE x.org_id=o.scoped_org),0) END scoped_billed,
   CASE WHEN o.mat_resp='GC' THEN 0 ELSE coalesce(sum(x.line_cost) FILTER (WHERE x.org_id=o.scoped_org),0) END scoped_cost,
   coalesce(sum(x.line_cost) FILTER (WHERE x.org_id=_org_id),0) own_cost
  FROM public.co_material_items x WHERE x.co_id=o.id) m
 CROSS JOIN LATERAL (SELECT
   CASE WHEN o.eq_resp='GC' THEN 0 ELSE coalesce(sum(x.billed_amount) FILTER (WHERE x.org_id=o.scoped_org),0) END scoped_billed,
   CASE WHEN o.eq_resp='GC' THEN 0 ELSE coalesce(sum(x.cost) FILTER (WHERE x.org_id=o.scoped_org),0) END scoped_cost,
   coalesce(sum(x.cost) FILTER (WHERE x.org_id=_org_id),0) own_cost
  FROM public.co_equipment_items x WHERE x.co_id=o.id) q
 ), wo AS (
 SELECT project_id,count(*) orders,sum(revenue) revenue,sum(cost) cost FROM per_order GROUP BY project_id
 ) SELECT coalesce(jsonb_agg(b.r || CASE WHEN b.is_wo THEN jsonb_build_object(
   'baseline_kind','work_orders','work_order_count',coalesce(w.orders,0),
   'work_order_value',coalesce(w.revenue,0),'work_order_cost',coalesce(w.cost,0),
   'original_value',coalesce(b.contract_value,0)+coalesce(w.revenue,0),
   'original_cost',coalesce(b.contract_cost,0)+coalesce(w.cost,0))
  ELSE jsonb_build_object('baseline_kind','contract','original_value',b.contract_value,'original_cost',b.contract_cost) END
  ORDER BY b.r->>'name',b.id),'[]'::jsonb) INTO enriched
 FROM baselines b LEFT JOIN wo w ON w.project_id=b.id;
 RETURN jsonb_set(report,'{projects}',enriched);
END $$;
REVOKE ALL ON FUNCTION public.get_company_yearly_report_with_baselines(uuid,date,date,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_company_yearly_report_with_baselines(uuid,date,date,uuid) TO authenticated;