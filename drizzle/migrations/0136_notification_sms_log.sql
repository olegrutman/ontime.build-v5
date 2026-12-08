CREATE TABLE public.notification_sms_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL,
  user_id uuid NOT NULL,
  notification_type text NOT NULL,
  recipient_phone text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','skipped','failed')),
  reason text,
  provider_sid text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (notification_id, user_id)
);
CREATE INDEX notification_sms_log_user_idx ON public.notification_sms_log (user_id, created_at DESC);
GRANT SELECT ON public.notification_sms_log TO authenticated;
GRANT ALL ON public.notification_sms_log TO service_role;
ALTER TABLE public.notification_sms_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own notification sms log" ON public.notification_sms_log
  FOR SELECT TO authenticated USING (user_id = auth.uid());