DO $$
DECLARE def text; tail text := 'FROM change_orders co;';
BEGIN
  def := pg_get_viewdef('public.change_orders_role_view'::regclass, true);
  IF position('work_started_at' in def) > 0 THEN RETURN; END IF;
  IF right(rtrim(def), length(tail)) <> tail THEN RAISE EXCEPTION 'Unexpected change_orders_role_view definition'; END IF;
  def := left(rtrim(def), length(rtrim(def)) - length(tail))
    || ', co.work_start_date, co.estimated_finish_date, co.work_started_at, co.work_completed_on, co.work_progress_checked_at FROM change_orders co';
  EXECUTE 'CREATE OR REPLACE VIEW public.change_orders_role_view WITH (security_invoker = on) AS ' || def;
END $$;