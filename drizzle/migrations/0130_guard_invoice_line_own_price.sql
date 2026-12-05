CREATE OR REPLACE FUNCTION public.guard_invoice_line_own_price()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_project uuid; v_from uuid; v_contract uuid; v_total numeric;
BEGIN
  IF NEW.source_co_id IS NULL OR auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.scheduled_value IS NOT DISTINCT FROM OLD.scheduled_value
     AND NEW.current_billed IS NOT DISTINCT FROM OLD.current_billed
     AND NEW.source_co_id IS NOT DISTINCT FROM OLD.source_co_id THEN RETURN NEW; END IF;
  SELECT i.project_id, i.contract_id, pc.from_org_id INTO v_project, v_contract, v_from
    FROM invoices i JOIN project_contracts pc ON pc.id = i.contract_id WHERE i.id = NEW.invoice_id;
  IF v_from IS NULL THEN RETURN NEW; END IF;
  SELECT b.grand_total INTO v_total FROM list_billable_change_orders(v_project, v_from) b
    WHERE b.co_id = NEW.source_co_id AND b.contract_id = v_contract LIMIT 1;
  IF v_total IS NULL THEN RETURN NEW; END IF;
  IF COALESCE(NEW.scheduled_value,0) > v_total + 0.01 OR COALESCE(NEW.current_billed,0) > v_total + 0.01 THEN
    RAISE EXCEPTION 'This invoice line uses a price higher than the agreed price of % for this order between these companies.', to_char(v_total,'FM$999,999,990.00');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS invoice_line_own_price_guard ON public.invoice_line_items;
CREATE TRIGGER invoice_line_own_price_guard BEFORE INSERT OR UPDATE ON public.invoice_line_items
FOR EACH ROW EXECUTE FUNCTION public.guard_invoice_line_own_price();