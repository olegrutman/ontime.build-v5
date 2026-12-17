ALTER TABLE public.actual_cost_entries
  ADD COLUMN cost_category text,
  ADD COLUMN equipment_vendor text,
  ADD COLUMN equipment_invoice_number text,
  ADD COLUMN rental_start date,
  ADD COLUMN rental_end date,
  ADD COLUMN equipment_document_path text,
  ADD COLUMN equipment_document_name text;

ALTER TABLE public.actual_cost_entries
  ADD CONSTRAINT actual_cost_entries_cost_category_check
  CHECK (cost_category IS NULL OR cost_category = 'equipment');

COMMENT ON COLUMN public.actual_cost_entries.cost_category IS 'equipment = a rental/equipment cost logged against the project. Crew companies also carry tracker_category = ''Equipment rental'' so the cost counts once in their Crew Tracker spending.';

CREATE INDEX actual_cost_entries_equipment_idx
  ON public.actual_cost_entries (organization_id, project_id, entry_date DESC)
  WHERE cost_category = 'equipment';

CREATE OR REPLACE FUNCTION public.validate_equipment_cost()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.cost_category IS DISTINCT FROM 'equipment' THEN
    IF TG_OP = 'UPDATE' AND OLD.cost_category = 'equipment' THEN
      RAISE EXCEPTION 'An equipment cost cannot be changed into another kind of cost';
    END IF;
    RETURN NEW;
  END IF;
  IF NOT public.user_in_org(auth.uid(), NEW.organization_id) THEN
    RAISE EXCEPTION 'Equipment costs must belong to your company';
  END IF;
  IF NEW.project_id IS NULL OR NOT public.can_see_project(NEW.project_id) OR NOT EXISTS (
    SELECT 1 FROM public.project_participants pp
    WHERE pp.project_id = NEW.project_id
      AND pp.organization_id = NEW.organization_id
      AND pp.invite_status = 'ACCEPTED'
  ) THEN
    RAISE EXCEPTION 'Your company is not on this project';
  END IF;
  IF TG_OP = 'INSERT' AND NEW.entered_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Invalid cost author';
  END IF;
  IF TG_OP = 'UPDATE' AND (NEW.organization_id <> OLD.organization_id OR NEW.project_id IS DISTINCT FROM OLD.project_id) THEN
    RAISE EXCEPTION 'An equipment cost cannot be moved to another company or project';
  END IF;
  IF NEW.lump_amount IS NULL OR NEW.lump_amount <= 0 THEN
    RAISE EXCEPTION 'Enter a positive equipment amount';
  END IF;
  IF NEW.rental_start IS NOT NULL AND NEW.rental_end IS NOT NULL AND NEW.rental_end < NEW.rental_start THEN
    RAISE EXCEPTION 'The off-rent date cannot be before the on-rent date';
  END IF;
  IF NEW.equipment_document_path IS NOT NULL
     AND NEW.equipment_document_path NOT LIKE NEW.organization_id::text || '/' || NEW.project_id::text || '/%' THEN
    RAISE EXCEPTION 'Invalid invoice file';
  END IF;
  NEW.cost_type := 'lump_sum';
  NEW.total_amount := round(NEW.lump_amount, 2);
  NEW.equipment_vendor := nullif(btrim(NEW.equipment_vendor), '');
  NEW.equipment_invoice_number := nullif(btrim(NEW.equipment_invoice_number), '');
  RETURN NEW;
END
$function$;

CREATE TRIGGER validate_equipment_cost
  BEFORE INSERT OR UPDATE ON public.actual_cost_entries
  FOR EACH ROW EXECUTE FUNCTION public.validate_equipment_cost();

CREATE POLICY equipment_invoices_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'equipment-invoices' AND EXISTS (
    SELECT 1 FROM public.project_participants p
    WHERE p.organization_id::text = (storage.foldername(storage.objects.name))[1]
      AND p.project_id::text = (storage.foldername(storage.objects.name))[2]
      AND p.invite_status = 'ACCEPTED'
      AND public.user_in_org((select auth.uid()), p.organization_id)
      AND public.can_see_project(p.project_id)));

CREATE POLICY equipment_invoices_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'equipment-invoices' AND EXISTS (
    SELECT 1 FROM public.project_participants p
    WHERE p.organization_id::text = (storage.foldername(storage.objects.name))[1]
      AND p.project_id::text = (storage.foldername(storage.objects.name))[2]
      AND p.invite_status = 'ACCEPTED'
      AND public.user_in_org((select auth.uid()), p.organization_id)
      AND public.can_see_project(p.project_id)));

CREATE POLICY equipment_invoices_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'equipment-invoices' AND EXISTS (
    SELECT 1 FROM public.project_participants p
    WHERE p.organization_id::text = (storage.foldername(storage.objects.name))[1]
      AND p.project_id::text = (storage.foldername(storage.objects.name))[2]
      AND p.invite_status = 'ACCEPTED'
      AND public.user_in_org((select auth.uid()), p.organization_id)
      AND public.can_see_project(p.project_id)));