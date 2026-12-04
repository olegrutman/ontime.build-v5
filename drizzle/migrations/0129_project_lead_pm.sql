ALTER TABLE public.project_participants ADD COLUMN IF NOT EXISTS lead_pm_user_id uuid;
CREATE INDEX IF NOT EXISTS project_participants_project_org_idx ON public.project_participants (project_id, organization_id);

CREATE OR REPLACE FUNCTION public.set_project_lead_pm(_project_id uuid, _org_id uuid, _user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.user_in_org(auth.uid(), _org_id) THEN
    RAISE EXCEPTION 'Only your own company can choose its project lead';
  END IF;
  IF _user_id IS NOT NULL AND NOT public.user_in_org(_user_id, _org_id) THEN
    RAISE EXCEPTION 'That person is not on your team';
  END IF;
  UPDATE public.project_participants SET lead_pm_user_id = _user_id
   WHERE project_id = _project_id AND organization_id = _org_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Your company is not on this project'; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_project_lead_pm(uuid, uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_project_lead_pm(uuid, uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_project_lead_pms(_project_id uuid)
RETURNS TABLE(organization_id uuid, organization_name text, user_id uuid, full_name text, job_title text, email text, phone text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT pp.organization_id, o.name, pp.lead_pm_user_id,
         COALESCE(NULLIF(pr.full_name,''), trim(concat(pr.first_name,' ',pr.last_name))), pr.job_title, pr.email, pr.phone
  FROM public.project_participants pp
  JOIN public.organizations o ON o.id = pp.organization_id
  LEFT JOIN public.profiles pr ON pr.user_id = pp.lead_pm_user_id
  WHERE pp.project_id = _project_id
    AND pp.lead_pm_user_id IS NOT NULL
    AND public.is_project_participant(auth.uid(), _project_id);
$$;
REVOKE EXECUTE ON FUNCTION public.get_project_lead_pms(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_project_lead_pms(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.route_notification_to_lead_pm()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _lead uuid;
BEGIN
  IF NEW.recipient_user_id IS NULL AND NEW.recipient_org_id IS NOT NULL
     AND NEW.entity_type = 'change_order' AND NEW.entity_id IS NOT NULL THEN
    SELECT pp.lead_pm_user_id INTO _lead
      FROM public.change_orders co
      JOIN public.project_participants pp ON pp.project_id = co.project_id AND pp.organization_id = NEW.recipient_org_id
     WHERE co.id = NEW.entity_id AND pp.lead_pm_user_id IS NOT NULL
     LIMIT 1;
    IF _lead IS NOT NULL AND _lead IS DISTINCT FROM auth.uid() THEN
      NEW.recipient_user_id := _lead;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS route_notification_to_lead_pm ON public.notifications;
CREATE TRIGGER route_notification_to_lead_pm BEFORE INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.route_notification_to_lead_pm();