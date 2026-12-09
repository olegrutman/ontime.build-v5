CREATE TABLE public.sms_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  phone text NOT NULL,
  disclosure_version text NOT NULL,
  disclosure_text text NOT NULL,
  source_page text NOT NULL,
  user_id uuid,
  user_agent text,
  ip_address text,
  consented_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (phone, disclosure_version)
);
CREATE INDEX sms_consents_user_id_idx ON public.sms_consents (user_id);

GRANT SELECT ON public.sms_consents TO authenticated;
GRANT ALL ON public.sms_consents TO service_role;
ALTER TABLE public.sms_consents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their own SMS consent" ON public.sms_consents
  FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.record_sms_consent(
  _full_name text,
  _phone text,
  _consented boolean,
  _disclosure_version text,
  _disclosure_text text,
  _source_page text,
  _user_agent text DEFAULT NULL
) RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := btrim(coalesce(_full_name, ''));
  v_digits text := regexp_replace(coalesce(_phone, ''), '\D', '', 'g');
  v_headers json;
  v_ip text;
  v_at timestamptz;
BEGIN
  IF _consented IS NOT TRUE THEN
    RAISE EXCEPTION 'consent_required';
  END IF;
  IF length(v_name) < 2 OR length(v_name) > 100 THEN
    RAISE EXCEPTION 'invalid_name';
  END IF;
  IF length(v_digits) = 11 AND left(v_digits, 1) = '1' THEN
    v_digits := substr(v_digits, 2);
  END IF;
  IF v_digits !~ '^[2-9][0-9]{2}[2-9][0-9]{6}$' THEN
    RAISE EXCEPTION 'invalid_phone';
  END IF;
  IF coalesce(_disclosure_version, '') !~ '^[A-Za-z0-9._-]{1,40}$'
     OR length(coalesce(_disclosure_text, '')) NOT BETWEEN 50 AND 2000
     OR coalesce(_source_page, '') !~ '^/[A-Za-z0-9/_-]{0,100}$' THEN
    RAISE EXCEPTION 'invalid_disclosure';
  END IF;

  BEGIN
    v_headers := current_setting('request.headers', true)::json;
    v_ip := btrim(split_part(v_headers->>'x-forwarded-for', ',', 1));
  EXCEPTION WHEN others THEN
    v_ip := NULL;
  END;

  INSERT INTO public.sms_consents
    (full_name, phone, disclosure_version, disclosure_text, source_page, user_id, user_agent, ip_address)
  VALUES
    (v_name, '+1' || v_digits, _disclosure_version, _disclosure_text, _source_page,
     auth.uid(), left(_user_agent, 400), nullif(left(v_ip, 60), ''))
  ON CONFLICT (phone, disclosure_version) DO NOTHING
  RETURNING consented_at INTO v_at;

  -- Same answer whether or not the number was already on file, so the form reveals nothing.
  RETURN coalesce(v_at, now());
END;
$$;

REVOKE ALL ON FUNCTION public.record_sms_consent(text, text, boolean, text, text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.record_sms_consent(text, text, boolean, text, text, text, text) TO anon, authenticated, service_role;