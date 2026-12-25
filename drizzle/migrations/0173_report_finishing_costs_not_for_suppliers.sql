-- A Supplier has no recorded commitments to calculate from, so nothing is calculated for it.
-- A company's own placed orders and supplier agreement count even when another company carries the project's materials; only shared estimates depend on that setting.
-- Reports: finishing costs worked out from saved agreements, orders, material commitments and crew budgets.
CREATE OR REPLACE FUNCTION public.get_company_yearly_report_with_forecast(_org_id uuid, _start_date date, _end_date date, _project_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$
DECLARE report jsonb; kind text; enriched jsonb;
BEGIN
 -- Permission, date and project checks happen in the wrapped report.
 report := public.get_company_yearly_report_with_baselines(_org_id,_start_date,_end_date,_project_id);
 kind := report->>'organization_type';
 WITH jobs AS (
  SELECT (x.r->>'id')::uuid id, x.r, x.ord FROM jsonb_array_elements(report->'projects') WITH ORDINALITY x(r,ord)
 ), contracts AS (
  -- Agreements where another company bills this one.
  SELECT c.id,c.project_id,c.from_role,
   coalesce(c.original_contract_sum+coalesce(c.co_approved_sum,0),c.contract_sum,0) current_value,
   coalesce(c.original_contract_sum,greatest(coalesce(c.contract_sum,0)-coalesce(c.co_approved_sum,0),0)) base_value
  FROM public.project_contracts c JOIN jobs j ON j.id=c.project_id
  WHERE c.to_org_id=_org_id AND c.from_org_id IS NOT NULL AND c.from_org_id<>_org_id AND c.from_role<>'Owner'
  AND c.status IN ('Active','Accepted','ACTIVE','ACCEPTED')
 ), contract_billed AS (
  SELECT c.project_id,c.from_role='Supplier' is_supplier,sum(coalesce(i.total_amount,0)) amount
  FROM public.invoices i JOIN contracts c ON c.id=i.contract_id
  WHERE i.status IN ('APPROVED','PAID') AND coalesce(i.approved_at,i.submitted_at,i.created_at)::date<=_end_date GROUP BY 1,2
 ), orders AS (
  SELECT co.id,co.project_id,co.status,co.completed_at,co.approved_amount,
   (co.status='submitted' AND co.org_id=_org_id AND co.submitted_at::date<=_end_date AND co.assigned_to_org_id IS NOT NULL AND co.assigned_to_org_id<>_org_id
    AND co.created_by_role IN ('TC','GC','TC_PM','GC_PM','Subcontractor','General Contractor')) is_pending
  FROM public.change_orders co JOIN jobs j ON j.id=co.project_id
  WHERE co.status IN ('approved','contracted','completed','submitted') AND (co.org_id=_org_id OR co.assigned_to_org_id=_org_id)
 ), order_costs AS (
  SELECT o.project_id,
   -- What the crew is owed on approved orders, whether or not it has invoiced yet.
   coalesce(sum(l.crew) FILTER (WHERE o.status<>'submitted'),0) crew_approved,
   coalesce(sum(l.crew) FILTER (WHERE o.is_pending),0) crew_pending,
   -- Material and equipment lines this company carries on orders whose work is not finished.
   coalesce(sum(m.cost+q.cost) FILTER (WHERE o.status IN ('approved','contracted') AND o.completed_at IS NULL),0) items_open,
   coalesce(sum(m.cost+q.cost) FILTER (WHERE o.is_pending),0) items_pending
  FROM orders o
  CROSS JOIN LATERAL (SELECT coalesce(sum(e.line_total),0) crew FROM public.co_labor_entries e LEFT JOIN public.co_line_items li ON li.id=e.co_line_item_id
   WHERE kind='TC' AND e.co_id=o.id AND e.entered_by_role='FC' AND e.org_id<>_org_id AND NOT coalesce(e.is_actual_cost,false)
   AND (o.approved_amount IS NULL OR li.approval_status IS DISTINCT FROM 'rejected')) l
  CROSS JOIN LATERAL (SELECT CASE WHEN EXISTS(SELECT 1 FROM public.purchase_orders po WHERE po.source_change_order_id=o.id AND po.pricing_owner_org_id=_org_id AND po.status::text IN ('ORDERED','READY_FOR_DELIVERY','DELIVERED','FINALIZED'))
    OR EXISTS(SELECT 1 FROM public.supplier_estimates se WHERE se.change_order_id=o.id AND se.status='APPROVED') THEN 0
    ELSE coalesce((SELECT sum(x.line_cost) FROM public.co_material_items x WHERE x.co_id=o.id AND x.org_id=_org_id),0) END cost) m
  CROSS JOIN LATERAL (SELECT coalesce(sum(x.cost),0) cost FROM public.co_equipment_items x WHERE x.co_id=o.id AND x.org_id=_org_id) q
  GROUP BY o.project_id
 ), materials AS (
  SELECT j.id,
   -- The company that carries materials on this project; work-order projects without a setting default to the Subcontractor.
   coalesce((SELECT c.material_responsibility FROM public.project_contracts c WHERE c.project_id=j.id AND (c.from_org_id=_org_id OR c.to_org_id=_org_id) AND c.from_role NOT IN ('Owner','Supplier') AND c.material_responsibility IS NOT NULL ORDER BY c.created_at,c.id LIMIT 1),'TC')=kind carries,
   coalesce((SELECT sum(se.total_amount) FROM public.supplier_estimates se WHERE se.project_id=j.id AND se.status='APPROVED'),0) estimates,
   coalesce((SELECT sum(po.po_total) FROM public.purchase_orders po WHERE po.project_id=j.id AND po.pricing_owner_org_id=_org_id AND po.status::text IN ('ORDERED','READY_FOR_DELIVERY','DELIVERED','FINALIZED')),0) ordered,
   coalesce((SELECT sum(i.total_amount) FROM public.invoices i JOIN public.purchase_orders po ON po.id=i.po_id WHERE i.project_id=j.id AND i.contract_id IS NULL AND po.pricing_owner_org_id=_org_id
    AND i.status IN ('APPROVED','PAID') AND coalesce(i.approved_at,i.submitted_at,i.created_at)::date<=_end_date),0) billed
  FROM jobs j
 ), crew AS (
  -- A Crew's finishing costs come from its own private job budget, category by category.
  SELECT b.project_id,
   greatest(b.labor-coalesce(sum(a.total_amount) FILTER (WHERE a.grp='labor'),0),0) labor,
   greatest(b.materials-coalesce(sum(a.total_amount) FILTER (WHERE a.grp='materials'),0),0) materials,
   greatest(b.tools_equipment-coalesce(sum(a.total_amount) FILTER (WHERE a.grp='tools_equipment'),0),0)
   +greatest(b.other-coalesce(sum(a.total_amount) FILTER (WHERE a.grp='other'),0),0) other
  FROM public.crew_project_budgets b JOIN jobs j ON j.id=b.project_id
  LEFT JOIN LATERAL (SELECT e.total_amount,
    CASE WHEN e.tracker_category='labor' OR (e.tracker_category IS NULL AND e.cost_type='hours') THEN 'labor'
     WHEN e.tracker_category IN ('Materials','Nails & fasteners') THEN 'materials'
     WHEN e.tracker_category IN ('Tools & blades','Equipment rental') THEN 'tools_equipment' ELSE 'other' END grp
   FROM public.actual_cost_entries e WHERE e.project_id=b.project_id AND e.organization_id=_org_id AND e.entry_date<=_end_date) a ON true
  WHERE kind='FC' AND b.organization_id=_org_id GROUP BY b.project_id,b.labor,b.materials,b.tools_equipment,b.other
 ), parts AS (
  SELECT j.id,j.r,j.ord,
   CASE WHEN kind='FC' THEN cr.labor ELSE greatest(greatest(
     coalesce((SELECT sum(c.current_value) FROM contracts c WHERE c.project_id=j.id AND c.from_role<>'Supplier'),0),
     coalesce((SELECT sum(c.base_value) FROM contracts c WHERE c.project_id=j.id AND c.from_role<>'Supplier'),0)+coalesce(oc.crew_approved,0))
    -coalesce((SELECT b.amount FROM contract_billed b WHERE b.project_id=j.id AND NOT b.is_supplier),0),0) END labor,
   CASE WHEN kind='FC' THEN cr.materials ELSE greatest(greatest(CASE WHEN m.carries THEN m.estimates ELSE 0 END,m.ordered,
     coalesce((SELECT sum(c.current_value) FROM contracts c WHERE c.project_id=j.id AND c.from_role='Supplier'),0))
    -m.billed-coalesce((SELECT b.amount FROM contract_billed b WHERE b.project_id=j.id AND b.is_supplier),0),0) END materials,
   CASE WHEN kind='FC' THEN cr.other ELSE coalesce(oc.items_open,0) END other,
   CASE WHEN kind='TC' THEN coalesce(oc.crew_pending,0)+coalesce(oc.items_pending,0) END pending_cost
  FROM jobs j JOIN materials m ON m.id=j.id LEFT JOIN order_costs oc ON oc.project_id=j.id LEFT JOIN crew cr ON cr.project_id=j.id
 ) SELECT coalesce(jsonb_agg(p.r || jsonb_build_object(
   'auto_remaining_cost',CASE WHEN kind IN ('GC','TC') OR (kind='FC' AND p.labor IS NOT NULL) THEN round(p.labor+p.materials+p.other,2) END,
   'auto_cost_parts',CASE WHEN kind IN ('GC','TC') OR (kind='FC' AND p.labor IS NOT NULL) THEN jsonb_build_object('labor',round(p.labor,2),'materials',round(p.materials,2),'other',round(p.other,2),'basis',CASE WHEN kind='FC' THEN 'crew_budget' ELSE 'agreements' END) END,
   'auto_pending_cost',round(p.pending_cost,2)) ORDER BY p.ord),'[]'::jsonb) INTO enriched
 FROM parts p;
 RETURN jsonb_set(report,'{projects}',enriched);
END $$;
REVOKE ALL ON FUNCTION public.get_company_yearly_report_with_forecast(uuid,date,date,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_company_yearly_report_with_forecast(uuid,date,date,uuid) TO authenticated;
