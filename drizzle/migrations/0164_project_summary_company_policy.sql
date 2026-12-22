ALTER POLICY company_summary_access ON public.project_summary_paragraphs
 USING (public.can_see_project(project_id)
 AND organization_id IN (SELECT organization_id FROM public.user_org_roles WHERE user_id = (select auth.uid()))
 AND (organization_id = (SELECT p.organization_id FROM public.projects p WHERE p.id = project_id)
 OR EXISTS (SELECT 1 FROM public.project_participants pp WHERE pp.project_id = project_summary_paragraphs.project_id AND pp.organization_id = project_summary_paragraphs.organization_id AND pp.invite_status='ACCEPTED')))
 WITH CHECK (public.can_see_project(project_id)
 AND organization_id IN (SELECT organization_id FROM public.user_org_roles WHERE user_id = (select auth.uid()))
 AND (organization_id = (SELECT p.organization_id FROM public.projects p WHERE p.id = project_id)
 OR EXISTS (SELECT 1 FROM public.project_participants pp WHERE pp.project_id = project_summary_paragraphs.project_id AND pp.organization_id = project_summary_paragraphs.organization_id AND pp.invite_status='ACCEPTED')));