ALTER TABLE public.project_contracts
  ADD COLUMN equipment_responsibility text;

ALTER TABLE public.project_contracts
  ADD CONSTRAINT project_contracts_equipment_responsibility_check
  CHECK (equipment_responsibility IS NULL OR equipment_responsibility IN ('GC', 'TC', 'FC'));

COMMENT ON COLUMN public.project_contracts.equipment_responsibility IS
  'Company role responsible for equipment on this contract: GC, TC or FC. New SOVs include equipment only when this matches the contract from_role.';

ALTER TABLE public.project_sov_items
  ADD COLUMN line_category text NOT NULL DEFAULT 'work';

ALTER TABLE public.project_sov_items
  ADD CONSTRAINT project_sov_items_line_category_check
  CHECK (line_category IN ('work', 'equipment'));

COMMENT ON COLUMN public.project_sov_items.line_category IS
  'Distinguishes ordinary work lines from equipment lines. Existing rows remain work lines with unchanged amounts.';

CREATE UNIQUE INDEX project_sov_items_one_equipment_line_idx
  ON public.project_sov_items (sov_id)
  WHERE line_category = 'equipment';

CREATE OR REPLACE FUNCTION public.auto_create_schedule_from_sov()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_from_role TEXT;
  v_to_role TEXT;
BEGIN
  IF COALESCE(NEW.line_category, 'work') = 'equipment' THEN
    RETURN NEW;
  END IF;

  SELECT pc.from_role, pc.to_role
  INTO v_from_role, v_to_role
  FROM public.project_sov ps
  JOIN public.project_contracts pc ON pc.id = ps.contract_id
  WHERE ps.id = NEW.sov_id;

  IF v_from_role = 'Subcontractor' AND v_to_role = 'General Contractor' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.project_schedule_items
      WHERE sov_item_id = NEW.id
    ) THEN
      INSERT INTO public.project_schedule_items (
        project_id, title, item_type, sov_item_id,
        start_date, progress, sort_order, dependency_ids
      ) VALUES (
        NEW.project_id, NEW.item_name, 'task', NEW.id,
        CURRENT_DATE, 0, NEW.sort_order, '{}'::uuid[]
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;