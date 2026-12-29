DROP POLICY IF EXISTS "GC/TC can create returns" ON public.returns;
CREATE POLICY "GC/TC can create returns" ON public.returns
FOR INSERT TO authenticated
WITH CHECK (
  created_by_user_id = auth.uid()
  AND public.user_in_org(auth.uid(), created_by_org_id)
  AND EXISTS (
    SELECT 1 FROM public.project_team pt
    WHERE pt.project_id = returns.project_id
      AND pt.org_id = returns.created_by_org_id
      AND pt.status = 'Accepted'
      AND pt.role = ANY (ARRAY['GeneralContractor', 'Subcontractor', 'General Contractor', 'Trade Contractor'])
  )
);