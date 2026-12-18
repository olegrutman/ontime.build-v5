CREATE OR REPLACE FUNCTION public.save_po_line_pricing(_po_id uuid, _lines jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_status public.po_status;
  v_org uuid;
  v_expected integer;
  v_updated integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to save pricing' USING ERRCODE = '42501';
  END IF;
  IF _lines IS NULL OR jsonb_typeof(_lines) <> 'array' THEN
    RAISE EXCEPTION 'No prices to save' USING ERRCODE = '22023';
  END IF;

  SELECT status, organization_id INTO v_status, v_org
  FROM public.purchase_orders WHERE id = _po_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order not found' USING ERRCODE = '42501';
  END IF;

  -- Same three rules as the row policies on po_line_items, checked once per save.
  IF NOT (
    public.can_supplier_edit_po_pricing(_po_id, v_uid)
    OR (v_status = 'ACTIVE' AND public.is_pm_role(v_uid) AND public.user_in_org(v_uid, v_org))
    OR (v_status = 'ACTIVE' AND public.is_supplier_raised_po(_po_id) AND public.user_in_org(v_uid, v_org))
  ) THEN
    RAISE EXCEPTION 'You cannot change pricing on this purchase order' USING ERRCODE = '42501';
  END IF;

  v_expected := jsonb_array_length(_lines);
  IF v_expected = 0 THEN RETURN 0; END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(_lines) AS x(id uuid, unit_price numeric)
    WHERE x.id IS NULL OR x.unit_price IS NULL
  ) THEN
    RAISE EXCEPTION 'Every line needs a price' USING ERRCODE = '22023';
  END IF;

  UPDATE public.po_line_items li
  SET unit_price = x.unit_price,
      line_total = x.unit_price * li.quantity,
      lead_time_days = x.lead_time_days,
      supplier_notes = NULLIF(x.supplier_notes, ''),
      original_unit_price = x.original_unit_price,
      price_adjusted_by_supplier = COALESCE(x.price_adjusted_by_supplier, false),
      adjustment_reason = NULLIF(x.adjustment_reason, ''),
      price_source = x.price_source
  FROM jsonb_to_recordset(_lines) AS x(
    id uuid,
    unit_price numeric,
    lead_time_days integer,
    supplier_notes text,
    original_unit_price numeric,
    price_adjusted_by_supplier boolean,
    adjustment_reason text,
    price_source text
  )
  WHERE li.id = x.id AND li.po_id = _po_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated <> v_expected THEN
    RAISE EXCEPTION 'Some lines are not on this purchase order' USING ERRCODE = '22023';
  END IF;

  RETURN v_updated;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_po_line_pricing(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_po_line_pricing(uuid, jsonb) TO authenticated, service_role;