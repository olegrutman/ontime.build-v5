DROP POLICY IF EXISTS "GC TC can designate suppliers" ON public.project_designated_suppliers;
DROP POLICY IF EXISTS "GC TC can update designated suppliers" ON public.project_designated_suppliers;
DROP POLICY IF EXISTS "GC TC can delete designated suppliers" ON public.project_designated_suppliers;

CREATE POLICY "GC TC can designate suppliers" ON public.project_designated_suppliers
FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.project_team pt
  JOIN public.user_org_roles uor ON uor.organization_id = pt.org_id
  WHERE pt.project_id = project_designated_suppliers.project_id
    AND uor.user_id = auth.uid()
    AND pt.role = ANY (ARRAY['GeneralContractor', 'Subcontractor', 'General Contractor', 'Trade Contractor'])
    AND pt.status = 'Accepted'
));

CREATE POLICY "GC TC can update designated suppliers" ON public.project_designated_suppliers
FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.project_team pt
  JOIN public.user_org_roles uor ON uor.organization_id = pt.org_id
  WHERE pt.project_id = project_designated_suppliers.project_id
    AND uor.user_id = auth.uid()
    AND pt.role = ANY (ARRAY['GeneralContractor', 'Subcontractor', 'General Contractor', 'Trade Contractor'])
    AND pt.status = 'Accepted'
));

CREATE POLICY "GC TC can delete designated suppliers" ON public.project_designated_suppliers
FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.project_team pt
  JOIN public.user_org_roles uor ON uor.organization_id = pt.org_id
  WHERE pt.project_id = project_designated_suppliers.project_id
    AND uor.user_id = auth.uid()
    AND pt.role = ANY (ARRAY['GeneralContractor', 'Subcontractor', 'General Contractor', 'Trade Contractor'])
    AND pt.status = 'Accepted'
));