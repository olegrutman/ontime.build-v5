CREATE OR REPLACE FUNCTION public.get_company_yearly_report_with_baselines(_org_id uuid, _start_date date, _end_date date, _project_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$
DECLARE report jsonb; kind text; enriched jsonb;
BEGIN
 report := public.get_company_yearly_report(_org_id,_start_date,_end_date,_project_id);
 kind := report->>'organization_type';
 WITH jobs AS (SELECT (r->>'id')::uuid id, r FROM jsonb_array_elements(report->'projects') r),
 contracts AS (
 SELECT c.*, coalesce(c.original_contract_sum,CASE WHEN c.contract_sum IS NOT NULL THEN greatest(c.contract_sum-coalesce(c.co_approved_sum,0),0) END) base_value
 FROM public.project_contracts c JOIN jobs j ON j.id=c.project_id
 WHERE c.status IN ('Active','Accepted','ACTIVE','ACCEPTED')
 AND (c.from_org_id=_org_id OR c.to_org_id=_org_id)
 ), baselines AS (
 SELECT j.id,j.r,
 CASE WHEN kind='GC' THEN (SELECT c.base_value FROM contracts c WHERE c.project_id=j.id AND c.from_role='Owner' AND c.to_org_id=_org_id ORDER BY c.created_at,c.id LIMIT 1)
 WHEN kind='SUPPLIER' THEN NULL
 ELSE (SELECT CASE WHEN count(*)=count(c.base_value) THEN sum(c.base_value) END FROM contracts c WHERE c.project_id=j.id AND c.from_org_id=_org_id) END original_value,
 (SELECT CASE WHEN count(*)=count(c.base_value) THEN sum(c.base_value) END FROM contracts c WHERE c.project_id=j.id AND c.to_org_id=_org_id AND c.from_org_id IS NOT NULL AND c.from_org_id<>_org_id AND c.from_role<>'Owner') original_cost
 FROM jobs j
 ) SELECT coalesce(jsonb_agg(r || jsonb_build_object('original_value',original_value,'original_cost',original_cost) ORDER BY r->>'name',id),'[]'::jsonb) INTO enriched FROM baselines;
 RETURN jsonb_set(report,'{projects}',enriched);
END $$;
REVOKE ALL ON FUNCTION public.get_company_yearly_report_with_baselines(uuid,date,date,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_company_yearly_report_with_baselines(uuid,date,date,uuid) TO authenticated;