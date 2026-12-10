CREATE OR REPLACE FUNCTION public.send_field_report_reminders(_force boolean DEFAULT false)
RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $$ SELECT 0; $$;
COMMENT ON FUNCTION public.send_field_report_reminders(boolean) IS 'Deprecated: no default reminder without request setup; configured requests use send_field_report_request_rules.';
DO $$ DECLARE j record; BEGIN
  FOR j IN SELECT jobid FROM cron.job WHERE jobname = 'field-report-reminders' LOOP
    PERFORM cron.unschedule(j.jobid);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.field_report_request_channels(_alert public.notifications)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE(array_agg(DISTINCT ch.channel), ARRAY[]::text[])
  FROM public.field_report_request_rules r
  JOIN public.projects p ON p.id = r.project_id AND p.status = 'active'
  CROSS JOIN LATERAL (
    SELECT 'email'::text AS channel WHERE r.via_email
    UNION ALL SELECT 'sms' WHERE r.via_text
  ) ch
  WHERE _alert.type = 'FIELD_REPORT_REMINDER'::public.notification_type
    AND r.enabled AND r.org_id IS NOT NULL AND r.target_org_id IS NOT NULL
    AND r.request_kind IN ('daily_report', 'progress_photos', 'material_needs')
    AND cardinality(r.days) > 0
    AND NOT EXISTS (SELECT 1 FROM unnest(r.days) d WHERE d IS NULL OR d < 1 OR d > 7)
    AND r.send_time IS NOT NULL AND extract(minute FROM r.send_time) = 0 AND extract(second FROM r.send_time) = 0
    AND (r.followup_time IS NULL OR (r.followup_time > r.send_time AND extract(minute FROM r.followup_time) = 0 AND extract(second FROM r.followup_time) = 0))
    AND EXISTS (SELECT 1 FROM public.project_contracts c WHERE c.project_id = r.project_id AND c.from_org_id = r.target_org_id AND c.to_org_id = r.org_id)
    AND EXISTS (SELECT 1 FROM public.project_participants pp WHERE pp.project_id = r.project_id AND pp.organization_id = r.target_org_id AND pp.invite_status = 'ACCEPTED')
    AND (r.recipient_user_id IS NULL OR EXISTS (SELECT 1 FROM public.user_org_roles u WHERE u.user_id = r.recipient_user_id AND u.organization_id = r.target_org_id))
    AND (
      (_alert.event_key LIKE 'field_report_rule:%'
        AND split_part(_alert.event_key, ':', 3) = r.id::text
        AND _alert.action_url LIKE '/project/' || r.project_id || '/daily-reports%'
        AND (
          (split_part(_alert.event_key, ':', 4) IN ('ask', 'followup') AND _alert.recipient_org_id = r.target_org_id
            AND _alert.recipient_user_id IS NOT NULL
            AND (r.recipient_user_id IS NULL OR r.recipient_user_id = _alert.recipient_user_id)
            AND public.user_in_org(_alert.recipient_user_id, r.target_org_id))
          OR (split_part(_alert.event_key, ':', 4) = 'missed' AND _alert.recipient_org_id = r.org_id
            AND (_alert.recipient_user_id IS NULL OR public.user_in_org(_alert.recipient_user_id, r.org_id)))
        ))
      OR (_alert.event_key LIKE 'field_report_request:%'
        AND split_part(_alert.event_key, ':', 3) = r.project_id::text
        AND split_part(_alert.event_key, ':', 4) = r.target_org_id::text
        AND r.request_kind = 'daily_report' AND _alert.recipient_org_id = r.target_org_id
        AND _alert.recipient_user_id IS NOT NULL
        AND (r.recipient_user_id IS NULL OR r.recipient_user_id = _alert.recipient_user_id)
        AND public.user_in_org(_alert.recipient_user_id, r.target_org_id))
    );
$$;
REVOKE ALL ON FUNCTION public.field_report_request_channels(public.notifications) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.field_report_request_channels(public.notifications) TO service_role;

CREATE OR REPLACE FUNCTION public.gate_field_report_request_delivery()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ DECLARE allowed text[]; BEGIN
  IF NEW.type = 'FIELD_REPORT_REMINDER'::public.notification_type THEN
    allowed := public.field_report_request_channels(NEW);
    IF NEW.delivery_channels IS NULL THEN
      NEW.delivery_channels := allowed;
    ELSE
      NEW.delivery_channels := ARRAY(SELECT x FROM unnest(NEW.delivery_channels) x WHERE x = ANY(allowed));
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.gate_field_report_request_delivery() FROM public, anon, authenticated;
CREATE TRIGGER gate_field_report_request_delivery BEFORE INSERT OR UPDATE ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.gate_field_report_request_delivery();

CREATE OR REPLACE FUNCTION public.field_report_notification_channels(_notification_id uuid)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE((SELECT ARRAY(SELECT c FROM unnest(public.field_report_request_channels(n)) c
    WHERE n.delivery_channels IS NULL OR c = ANY(n.delivery_channels))
    FROM public.notifications n WHERE n.id = _notification_id AND n.type = 'FIELD_REPORT_REMINDER'::public.notification_type), ARRAY[]::text[]);
$$;
REVOKE ALL ON FUNCTION public.field_report_notification_channels(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.field_report_notification_channels(uuid) TO service_role;