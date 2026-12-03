DO $$
DECLARE
  f text;
BEGIN
  SELECT pg_get_functiondef('public.track_co_correction()'::regprocedure) INTO f;
  f := replace(
    f,
    '''completed_at'',''completed_by_user_id''])',
    '''completed_at'',''completed_by_user_id'',''labor_pricing_method''])'
  );
  IF (length(f) - length(replace(f, 'labor_pricing_method', ''))) / length('labor_pricing_method') <> 2 THEN
    RAISE EXCEPTION 'Could not guard both sides of the item pricing-method comparison';
  END IF;
  EXECUTE f;
END
$$;