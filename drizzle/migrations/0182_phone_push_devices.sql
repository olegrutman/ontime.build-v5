CREATE TABLE public.phone_push_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('ios', 'android')),
  token text NOT NULL UNIQUE CHECK (length(token) BETWEEN 16 AND 4096),
  apns_sandbox boolean,
  app_version text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX phone_push_devices_user_idx ON public.phone_push_devices (user_id, last_seen_at DESC);

GRANT SELECT ON public.phone_push_devices TO authenticated;
GRANT ALL ON public.phone_push_devices TO service_role;

ALTER TABLE public.phone_push_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "People read their own phones"
  ON public.phone_push_devices FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- Registers the phone the caller is holding. A token that belonged to someone else moves to the caller,
-- so the person who signed out of this phone stops getting alerts on it.
CREATE OR REPLACE FUNCTION public.register_phone_push_device(_platform text, _token text, _app_version text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _id uuid;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not signed in' USING ERRCODE = '42501';
  END IF;
  IF _platform NOT IN ('ios', 'android') OR _token IS NULL OR length(_token) NOT BETWEEN 16 AND 4096 THEN
    RAISE EXCEPTION 'Invalid phone registration' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.phone_push_devices AS d (user_id, platform, token, app_version)
  VALUES (_uid, _platform, _token, left(_app_version, 40))
  ON CONFLICT (token) DO UPDATE
    SET user_id = EXCLUDED.user_id,
        platform = EXCLUDED.platform,
        app_version = EXCLUDED.app_version,
        apns_sandbox = CASE WHEN d.user_id = EXCLUDED.user_id THEN d.apns_sandbox ELSE NULL END,
        updated_at = now(),
        last_seen_at = now()
  RETURNING d.id INTO _id;

  -- Old phones nobody opens any more fall off the end.
  DELETE FROM public.phone_push_devices
  WHERE user_id = _uid
    AND id NOT IN (
      SELECT id FROM public.phone_push_devices
      WHERE user_id = _uid
      ORDER BY last_seen_at DESC, id
      LIMIT 10
    );

  RETURN _id;
END;
$$;

CREATE OR REPLACE FUNCTION public.unregister_phone_push_device(_token text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.phone_push_devices
  WHERE token = _token AND user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.register_phone_push_device(text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unregister_phone_push_device(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_phone_push_device(text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.unregister_phone_push_device(text) TO authenticated, service_role;

-- One alert reaches one phone at most once: the sender claims this row before it sends.
CREATE UNIQUE INDEX notification_deliveries_phone_once
  ON public.notification_deliveries (notification_id, subscription_id)
  WHERE channel = 'phone';

-- Alerts waiting to go to phones. The one-time code proves to the server that the request came from here.
CREATE TABLE public.phone_push_outbox (
  notification_id uuid PRIMARY KEY REFERENCES public.notifications(id) ON DELETE CASCADE,
  nonce text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX phone_push_outbox_created_idx ON public.phone_push_outbox (created_at);

GRANT ALL ON public.phone_push_outbox TO service_role;

-- No policies: only the app's server reads it.
ALTER TABLE public.phone_push_outbox ENABLE ROW LEVEL SECURITY;

-- Asks the app's server to deliver a new alert to the recipient's phones. Only when a phone is registered,
-- and never in the way of the alert itself.
CREATE OR REPLACE FUNCTION public.enqueue_phone_push()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _nonce text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.phone_push_devices d
    WHERE (NEW.recipient_user_id IS NOT NULL AND d.user_id = NEW.recipient_user_id)
       OR (NEW.recipient_user_id IS NULL AND NEW.recipient_org_id IS NOT NULL AND d.user_id IN (
            SELECT r.user_id FROM public.user_org_roles r WHERE r.organization_id = NEW.recipient_org_id))
  ) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.phone_push_outbox (notification_id, nonce) VALUES (NEW.id, _nonce);

  PERFORM net.http_post(
    url := 'https://project--0472b31b-6392-4b41-a53c-39449b9a1426.lovable.app/api/public/hooks/phone-push',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('notification_id', NEW.id, 'nonce', _nonce),
    timeout_milliseconds := 8000
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_phone_push() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER notifications_enqueue_phone_push
  AFTER INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.enqueue_phone_push();