DO $do$
DECLARE src text;
BEGIN
  SELECT pg_get_functiondef('public.report_nte_usage(uuid, numeric)'::regprocedure) INTO src;
  IF position('x IS NOT NULL LOOP' in src) = 0 THEN RAISE EXCEPTION 'unexpected function body'; END IF;
  src := replace(src, 'x IS NOT NULL LOOP',
    'x IS NOT NULL AND (c.status <> ''draft'' OR x = c.org_id) LOOP');
  EXECUTE src;
END $do$;