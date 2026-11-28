DO $$ DECLARE f text; BEGIN
 SELECT pg_get_functiondef('public.restore_reverted_crew_agreement()'::regprocedure) INTO f;
 f:=replace(f,'IF current_setting(''app.restoring_crew_version'',true)=''on'' THEN', 'IF current_setting(''app.restoring_crew_version'',true)=''on'' OR current_setting(''app.crew_labor_review'',true)=''on'' THEN');
 EXECUTE f;
END $$;