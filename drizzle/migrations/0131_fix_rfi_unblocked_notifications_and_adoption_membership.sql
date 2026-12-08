CREATE OR REPLACE FUNCTION public.notify_co_rfi_unblocked()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'answered' AND OLD.status IS DISTINCT FROM 'answered' THEN
    INSERT INTO public.notifications (
      recipient_org_id, recipient_user_id, type, title, body,
      entity_id, entity_type, action_url
    )
    SELECT DISTINCT
      pp.organization_id,
      pp.lead_pm_user_id,
      'RFI_ANSWERED'::public.notification_type,
      'RFI Answered — You Can Proceed',
      NEW.rfi_number || ' "' || NEW.title || '" has been answered. ' || co.co_number || ' is no longer blocked.',
      co.id,
      'change_order',
      '/project/' || co.project_id || '/change-orders/' || co.id
    FROM public.change_orders co
    JOIN public.project_participants pp
      ON pp.project_id = co.project_id
      AND pp.organization_id = co.org_id
      AND pp.invite_status = 'ACCEPTED'
    WHERE co.blocked_by_rfi_id = NEW.id
      AND co.project_id = NEW.project_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_project_adoption(
  p_project_id uuid,
  p_owner_org_id uuid,
  p_contract_mode text,
  p_project_type text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT pp.role INTO v_role
  FROM public.project_participants pp
  WHERE pp.project_id = p_project_id
    AND public.user_in_org(auth.uid(), pp.organization_id)
    AND pp.organization_id = p_owner_org_id
    AND pp.invite_status = 'ACCEPTED'
  LIMIT 1;

  IF v_role IS NULL OR v_role NOT IN ('GC','TC') THEN
    RAISE EXCEPTION 'Not authorized to complete setup for this project';
  END IF;

  UPDATE public.projects
  SET setup_completion_required = false,
      contract_mode = COALESCE(p_contract_mode, contract_mode),
      project_type = COALESCE(NULLIF(p_project_type, ''), project_type),
      organization_id = p_owner_org_id
  WHERE id = p_project_id;
END;
$$;
