ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS sms_prompt_dismissed_at timestamptz,
  ADD COLUMN IF NOT EXISTS sms_prompt_dismiss_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.sms_opt_in_prompt_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_digits text;
  v_has boolean := false;
  v_settings record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT regexp_replace(coalesce(phone, ''), '\D', '', 'g') INTO v_digits
  FROM public.profiles WHERE user_id = v_uid;
  v_digits := coalesce(v_digits, '');
  IF length(v_digits) = 11 AND left(v_digits, 1) = '1' THEN
    v_digits := substr(v_digits, 2);
  END IF;
  IF length(v_digits) = 10 THEN
    v_has := EXISTS (SELECT 1 FROM public.sms_consents WHERE phone = '+1' || v_digits);
  END IF;

  SELECT notify_sms, sms_prompt_dismissed_at, sms_prompt_dismiss_count INTO v_settings
  FROM public.user_settings WHERE user_id = v_uid;

  RETURN jsonb_build_object(
    'has_consent', v_has,
    'notify_sms', coalesce(v_settings.notify_sms, true),
    'dismissed_at', v_settings.sms_prompt_dismissed_at,
    'dismiss_count', coalesce(v_settings.sms_prompt_dismiss_count, 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.dismiss_sms_opt_in_prompt()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  INSERT INTO public.user_settings (user_id, sms_prompt_dismissed_at, sms_prompt_dismiss_count)
  VALUES (v_uid, now(), 1)
  ON CONFLICT (user_id) DO UPDATE
    SET sms_prompt_dismissed_at = now(),
        sms_prompt_dismiss_count = public.user_settings.sms_prompt_dismiss_count + 1;
END;
$$;

REVOKE ALL ON FUNCTION public.sms_opt_in_prompt_state() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.dismiss_sms_opt_in_prompt() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sms_opt_in_prompt_state() TO authenticated;
GRANT EXECUTE ON FUNCTION public.dismiss_sms_opt_in_prompt() TO authenticated;