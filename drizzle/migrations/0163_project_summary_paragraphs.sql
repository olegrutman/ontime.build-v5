CREATE TABLE public.project_summary_paragraphs (
 project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 start_date date NOT NULL, end_date date NOT NULL,
 paragraph text NOT NULL CHECK (char_length(paragraph) <= 6000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (project_id, organization_id, start_date, end_date),
 CHECK(start_date <= end_date)
);
CREATE INDEX project_summary_paragraphs_org_idx ON public.project_summary_paragraphs(organization_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_summary_paragraphs TO authenticated;
GRANT ALL ON public.project_summary_paragraphs TO service_role;
ALTER TABLE public.project_summary_paragraphs ENABLE ROW LEVEL SECURITY;
CREATE POLICY company_summary_access ON public.project_summary_paragraphs FOR ALL TO authenticated
 USING (public.can_see_project(project_id) AND public.user_in_org(auth.uid(), organization_id))
 WITH CHECK (public.can_see_project(project_id) AND public.user_in_org(auth.uid(), organization_id));