CREATE OR REPLACE FUNCTION public.get_company_yearly_report(_org_id uuid, _start_date date, _end_date date, _project_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
DECLARE result jsonb; org_kind text;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (
 SELECT 1 FROM user_org_roles u LEFT JOIN member_permissions m ON m.user_org_role_id=u.id
 WHERE u.user_id=auth.uid() AND u.organization_id=_org_id
 AND (u.is_admin OR coalesce(m.can_view_financials,u.role::text IN ('GC_PM','TC_PM')))
 ) THEN RAISE EXCEPTION 'Financial reporting access is required for this company' USING ERRCODE='42501'; END IF;
 IF _start_date IS NULL OR _end_date IS NULL OR _end_date < _start_date OR _end_date-_start_date>3660 THEN RAISE EXCEPTION 'Choose a valid reporting period of ten years or less' USING ERRCODE='22007'; END IF;
 IF _project_id IS NOT NULL AND NOT can_see_project(_project_id) THEN RAISE EXCEPTION 'Project access is required' USING ERRCODE='42501'; END IF;
 SELECT type::text INTO org_kind FROM organizations WHERE id=_org_id;
 WITH jobs AS (
 SELECT p.id,p.name FROM projects p WHERE NOT coalesce(p.is_practice,false) AND can_see_project(p.id)
 AND (_project_id IS NULL OR p.id=_project_id)
 AND (p.organization_id=_org_id OR EXISTS(SELECT 1 FROM project_participants pp WHERE pp.project_id=p.id AND pp.organization_id=_org_id AND pp.invite_status='ACCEPTED'))
 ), invoice_parties AS (
 SELECT i.id,i.project_id,i.total_amount,i.status,coalesce(i.approved_at,i.submitted_at,i.created_at)::date bill_date,i.paid_at::date pay_date,
 CASE WHEN c.id IS NOT NULL THEN CASE WHEN c.from_org_id=_org_id THEN 'income' WHEN c.to_org_id=_org_id THEN 'cost' END
 ELSE CASE WHEN s.organization_id=_org_id THEN 'income' WHEN po.pricing_owner_org_id=_org_id THEN 'cost' END END direction
 FROM invoices i JOIN jobs j ON j.id=i.project_id
 LEFT JOIN project_contracts c ON c.id=i.contract_id
 LEFT JOIN purchase_orders po ON po.id=i.po_id AND i.contract_id IS NULL
 LEFT JOIN suppliers s ON s.id=po.supplier_id WHERE i.status IN ('APPROVED','PAID')
 ), events AS (
 SELECT project_id,bill_date event_date,CASE WHEN direction='income' THEN coalesce(total_amount,0) ELSE 0 END revenue,
 CASE WHEN direction='cost' THEN coalesce(total_amount,0) ELSE 0 END costs,0::numeric collected,0::numeric paid,0::numeric equipment,0::numeric private_cost FROM invoice_parties WHERE direction IS NOT NULL
 UNION ALL SELECT project_id,pay_date,0,0,CASE WHEN direction='income' THEN coalesce(total_amount,0) ELSE 0 END,
 CASE WHEN direction='cost' THEN coalesce(total_amount,0) ELSE 0 END,0,0 FROM invoice_parties WHERE direction IS NOT NULL AND status='PAID' AND pay_date IS NOT NULL
 UNION ALL SELECT b.project_id,b.billed_at,coalesce(b.billed_amount,0),0,0,0,0,0 FROM gc_owner_billings b JOIN jobs j ON j.id=b.project_id WHERE b.gc_org_id=_org_id AND org_kind='GC'
 UNION ALL SELECT b.project_id,b.collected_at,0,0,coalesce(b.collected_amount,0),0,0,0 FROM gc_owner_billings b JOIN jobs j ON j.id=b.project_id WHERE b.gc_org_id=_org_id AND org_kind='GC' AND b.collected_at IS NOT NULL
 UNION ALL SELECT a.project_id,a.entry_date,0,coalesce(a.total_amount,0),0,0,
 CASE WHEN a.cost_category='equipment' OR a.tracker_category='Equipment rental' THEN coalesce(a.total_amount,0) ELSE 0 END,coalesce(a.total_amount,0)
 FROM actual_cost_entries a JOIN jobs j ON j.id=a.project_id WHERE a.organization_id=_org_id
 ), period_totals AS (
 SELECT project_id,sum(revenue) billed,sum(costs) costs,sum(collected) collected,sum(paid) paid,sum(equipment) equipment,sum(private_cost) private_cost FROM events WHERE event_date BETWEEN _start_date AND _end_date GROUP BY project_id
 ), cumulative AS (
 SELECT project_id,sum(revenue) billed_to_date,sum(collected) collected_to_date FROM events WHERE event_date<=_end_date GROUP BY project_id
 ), values_now AS (
 SELECT j.id,
 CASE WHEN org_kind='GC' THEN coalesce(
 (SELECT coalesce(c.owner_contract_value,c.contract_sum) FROM project_contracts c WHERE c.project_id=j.id AND c.from_role='Owner' AND c.to_org_id=_org_id ORDER BY c.created_at,c.id LIMIT 1),
 (SELECT c.owner_contract_value FROM project_contracts c WHERE c.project_id=j.id AND c.to_org_id=_org_id AND c.from_role='Subcontractor' AND c.owner_contract_value>0 ORDER BY c.created_at,c.id LIMIT 1))
 WHEN org_kind='SUPPLIER' THEN (SELECT sum(po.po_total) FROM purchase_orders po JOIN suppliers s ON s.id=po.supplier_id WHERE po.project_id=j.id AND s.organization_id=_org_id AND po.status::text IN ('ORDERED','DELIVERED','FINALIZED'))
 ELSE (SELECT sum(coalesce(c.original_contract_sum+c.co_approved_sum,c.contract_sum)) FROM project_contracts c WHERE c.project_id=j.id AND c.from_org_id=_org_id AND c.status NOT IN ('Rejected','Cancelled','REJECTED','CANCELLED')) END approved_value,
 (SELECT coalesce(sum(coalesce(co.tc_submitted_price,0)),0) FROM change_orders co WHERE co.project_id=j.id AND co.org_id=_org_id AND co.status='submitted' AND co.submitted_at::date<=_end_date AND co.assigned_to_org_id IS NOT NULL AND co.assigned_to_org_id<>_org_id AND co.created_by_role IN ('TC','GC','TC_PM','GC_PM','Subcontractor','General Contractor')) pending_value FROM jobs j
 ), rows AS (
 SELECT j.id,j.name,v.approved_value,coalesce(v.pending_value,0) pending_value,
 coalesce(t.billed,0) billed,coalesce(t.costs,0) costs,coalesce(t.collected,0) collected,coalesce(t.paid,0) paid,
 coalesce(t.equipment,0) equipment,coalesce(t.private_cost,0) private_cost,coalesce(c.billed_to_date,0) billed_to_date,
 greatest(coalesce(c.billed_to_date,0)-coalesce(c.collected_to_date,0),0) unpaid,
 CASE WHEN v.approved_value IS NULL THEN NULL ELSE greatest(v.approved_value-coalesce(c.billed_to_date,0),0) END remaining
 FROM jobs j LEFT JOIN period_totals t ON t.project_id=j.id LEFT JOIN cumulative c ON c.project_id=j.id LEFT JOIN values_now v ON v.id=j.id
 ), monthly AS (
 SELECT to_char(date_trunc('month',event_date),'YYYY-MM') AS "month",sum(revenue) billed,sum(costs) costs,sum(collected) collected,sum(paid) paid FROM events WHERE event_date BETWEEN _start_date AND _end_date GROUP BY 1
 ) SELECT jsonb_build_object('projects',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.name,r.id) FROM rows r),'[]'::jsonb),
 'monthly',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m."month") FROM monthly m),'[]'::jsonb),'organization_type',org_kind) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_company_yearly_report(uuid,date,date,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_company_yearly_report(uuid,date,date,uuid) TO authenticated;