DO $$
DECLARE f text; marker text := ' INSERT INTO public.co_corrections(co_id,from_org_id,to_org_id,project_id,changed_by)';
BEGIN
  SELECT pg_get_functiondef('public.track_co_correction()'::regprocedure) INTO f;
  IF position(marker in f) = 0 THEN RAISE EXCEPTION 'insert marker not found'; END IF;
  f := replace(f, marker,
    ' IF NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=oid AND type=''FC'') AND (c.status NOT IN (''approved'',''contracted'') OR EXISTS(SELECT 1 FROM public.organizations WHERE id=recipient AND type=''FC'')) THEN RETURN NULL; END IF;' || chr(10) || marker);
  EXECUTE f;
END $$;
DELETE FROM public.co_corrections c USING public.organizations fo, public.change_orders co
WHERE fo.id=c.from_org_id AND co.id=c.co_id AND fo.type<>'FC' AND c.submitted_version IS NULL
  AND c.co_id IN ('2c30463a-a66c-435c-a79f-1f8276399579','8709ba87-1285-41bf-afbe-68e63683f29e')
  AND co.status NOT IN ('approved','contracted');