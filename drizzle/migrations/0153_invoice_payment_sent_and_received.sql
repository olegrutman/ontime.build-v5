ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'INVOICE_PAYMENT_SENT';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'INVOICE_PAYMENT_CORRECTED';

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS payment_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_sent_by uuid,
  ADD COLUMN IF NOT EXISTS payment_sent_method text,
  ADD COLUMN IF NOT EXISTS payment_sent_reference text,
  ADD COLUMN IF NOT EXISTS payment_sent_note text;

CREATE TABLE public.invoice_payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('SENT','RECEIVED','SENT_CORRECTED','RECEIVED_CORRECTED')),
  actor_user_id uuid,
  actor_org_id uuid,
  payment_date timestamptz,
  method text,
  reference text,
  note text,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invoice_payment_events_invoice_idx ON public.invoice_payment_events (invoice_id, created_at);
GRANT SELECT ON public.invoice_payment_events TO authenticated;
GRANT ALL ON public.invoice_payment_events TO service_role;
ALTER TABLE public.invoice_payment_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Invoice viewers can read payment history" ON public.invoice_payment_events
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_payment_events.invoice_id));

CREATE OR REPLACE FUNCTION public._invoice_payment_parties(_invoice_id uuid)
RETURNS TABLE(issuer_org uuid, payer_org uuid, payer_org_alt uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT COALESCE(pc.from_org_id, s.organization_id),
         COALESCE(pc.to_org_id, po.pricing_owner_org_id, po.organization_id),
         CASE WHEN pc.id IS NULL THEN po.organization_id END
  FROM invoices i
  LEFT JOIN project_contracts pc ON pc.id = i.contract_id
  LEFT JOIN purchase_orders po ON i.contract_id IS NULL AND po.id = i.po_id
  LEFT JOIN suppliers s ON s.id = po.supplier_id
  WHERE i.id = _invoice_id
$$;
REVOKE ALL ON FUNCTION public._invoice_payment_parties(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_invoice_payment_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(current_setting('app.invoice_payment_rpc', true), '') = 'on' THEN
    RETURN NEW;
  END IF;
  IF (NEW.status = 'PAID') IS DISTINCT FROM (OLD.status = 'PAID')
     OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
     OR NEW.paid_by IS DISTINCT FROM OLD.paid_by
     OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
     OR NEW.payment_reference IS DISTINCT FROM OLD.payment_reference
     OR NEW.payment_note IS DISTINCT FROM OLD.payment_note
     OR NEW.payment_sent_at IS DISTINCT FROM OLD.payment_sent_at
     OR NEW.payment_sent_by IS DISTINCT FROM OLD.payment_sent_by
     OR NEW.payment_sent_method IS DISTINCT FROM OLD.payment_sent_method
     OR NEW.payment_sent_reference IS DISTINCT FROM OLD.payment_sent_reference
     OR NEW.payment_sent_note IS DISTINCT FROM OLD.payment_sent_note THEN
    RAISE EXCEPTION 'Use the payment buttons on the invoice to record or correct a payment.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_invoice_payment_fields BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.guard_invoice_payment_fields();

CREATE OR REPLACE FUNCTION public.record_invoice_payment_sent(
  _invoice_id uuid, _sent_on date, _method text DEFAULT NULL, _reference text DEFAULT NULL, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _inv invoices; _p record; _org uuid; _actor record; _at timestamptz;
  _m text := NULLIF(left(btrim(COALESCE(_method,'')), 50), '');
  _r text := NULLIF(left(btrim(COALESCE(_reference,'')), 100), '');
  _n text := NULLIF(left(btrim(COALESCE(_note,'')), 500), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to record a payment.'; END IF;
  SELECT * INTO _inv FROM invoices WHERE id = _invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found.'; END IF;
  SELECT * INTO _p FROM _invoice_payment_parties(_invoice_id);
  IF _p.payer_org IS NOT NULL AND user_in_org(auth.uid(), _p.payer_org) THEN _org := _p.payer_org;
  ELSIF _p.payer_org_alt IS NOT NULL AND user_in_org(auth.uid(), _p.payer_org_alt) THEN _org := _p.payer_org_alt;
  ELSE RAISE EXCEPTION 'Only the company paying this invoice can record a payment sent.';
  END IF;
  IF _inv.status <> 'APPROVED' THEN RAISE EXCEPTION 'A payment can only be recorded on an approved, unpaid invoice.'; END IF;
  IF _inv.payment_sent_at IS NOT NULL THEN RAISE EXCEPTION 'A payment sent is already recorded on this invoice. Correct it first.'; END IF;
  IF _sent_on IS NULL OR _sent_on > current_date + 1 THEN RAISE EXCEPTION 'Choose a payment date that is not in the future.'; END IF;
  _at := (_sent_on::timestamp + interval '12 hours') AT TIME ZONE 'UTC';

  PERFORM set_config('app.invoice_payment_rpc', 'on', true);
  UPDATE invoices SET payment_sent_at = _at, payment_sent_by = auth.uid(),
    payment_sent_method = _m, payment_sent_reference = _r, payment_sent_note = _n
  WHERE id = _invoice_id;
  PERFORM set_config('app.invoice_payment_rpc', 'off', true);

  INSERT INTO invoice_payment_events(invoice_id, event_type, actor_user_id, actor_org_id, payment_date, method, reference, note)
  VALUES (_invoice_id, 'SENT', auth.uid(), _org, _at, _m, _r, _n);

  BEGIN
    SELECT * INTO _actor FROM public.get_actor_info();
    INSERT INTO project_activity(project_id, activity_type, description, actor_user_id, actor_name, actor_company, metadata)
    VALUES (_inv.project_id, 'INVOICE_PAYMENT_SENT', format('Payment sent recorded on invoice %s', _inv.invoice_number),
      auth.uid(), _actor.actor_name, _actor.actor_company,
      jsonb_build_object('invoice_id', _inv.id, 'invoice_number', _inv.invoice_number));
    IF _p.issuer_org IS NOT NULL THEN
      INSERT INTO notifications(recipient_org_id, type, title, body, entity_type, entity_id, action_url)
      VALUES (_p.issuer_org, 'INVOICE_PAYMENT_SENT', 'Payment sent: ' || _inv.invoice_number,
        COALESCE((SELECT name FROM organizations WHERE id = _org), 'Your client') || ' recorded a payment of $' ||
          to_char(ROUND(_inv.total_amount::numeric, 2), 'FM999,999,990.00') || ' sent on ' || to_char(_sent_on, 'Mon FMDD') ||
          COALESCE(' by ' || _m, '') || '. Confirm it once you receive it.',
        'INVOICE', _inv.id, '/project/' || _inv.project_id || '/invoices?invoice=' || _inv.id);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Payment sent alert failed for invoice %: %', _inv.id, SQLERRM;
  END;
END $$;

CREATE OR REPLACE FUNCTION public.confirm_invoice_payment_received(
  _invoice_id uuid, _received_on date, _method text DEFAULT NULL, _reference text DEFAULT NULL, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _inv invoices; _p record; _at timestamptz;
  _m text := NULLIF(left(btrim(COALESCE(_method,'')), 50), '');
  _r text := NULLIF(left(btrim(COALESCE(_reference,'')), 100), '');
  _n text := NULLIF(left(btrim(COALESCE(_note,'')), 500), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to confirm a payment.'; END IF;
  SELECT * INTO _inv FROM invoices WHERE id = _invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found.'; END IF;
  SELECT * INTO _p FROM _invoice_payment_parties(_invoice_id);
  IF _p.issuer_org IS NULL OR NOT user_in_org(auth.uid(), _p.issuer_org) THEN
    RAISE EXCEPTION 'Only the company that issued this invoice can confirm the payment was received.';
  END IF;
  IF _inv.status = 'PAID' THEN RAISE EXCEPTION 'This invoice is already marked paid.'; END IF;
  IF _inv.status <> 'APPROVED' THEN RAISE EXCEPTION 'Only an approved invoice can be marked paid.'; END IF;
  IF _received_on IS NULL OR _received_on > current_date + 1 THEN RAISE EXCEPTION 'Choose a payment date that is not in the future.'; END IF;
  _at := (_received_on::timestamp + interval '12 hours') AT TIME ZONE 'UTC';
  _m := COALESCE(_m, _inv.payment_sent_method);
  _r := COALESCE(_r, _inv.payment_sent_reference);

  PERFORM set_config('app.invoice_payment_rpc', 'on', true);
  UPDATE invoices SET status = 'PAID', paid_at = _at, paid_by = auth.uid(),
    payment_method = _m, payment_reference = _r, payment_note = _n
  WHERE id = _invoice_id;
  PERFORM set_config('app.invoice_payment_rpc', 'off', true);

  INSERT INTO invoice_payment_events(invoice_id, event_type, actor_user_id, actor_org_id, payment_date, method, reference, note)
  VALUES (_invoice_id, 'RECEIVED', auth.uid(), _p.issuer_org, _at, _m, _r, _n);
END $$;

CREATE OR REPLACE FUNCTION public.correct_invoice_payment(_invoice_id uuid, _reason text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _inv invoices; _p record; _kind text; _org uuid; _other uuid; _actor record;
  _why text := left(btrim(COALESCE(_reason,'')), 500);
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to correct a payment.'; END IF;
  IF length(_why) < 3 THEN RAISE EXCEPTION 'Add a reason for the correction.'; END IF;
  SELECT * INTO _inv FROM invoices WHERE id = _invoice_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found.'; END IF;
  SELECT * INTO _p FROM _invoice_payment_parties(_invoice_id);

  IF _inv.status = 'PAID' THEN
    IF _p.issuer_org IS NULL OR NOT user_in_org(auth.uid(), _p.issuer_org) THEN
      RAISE EXCEPTION 'Only the company that issued this invoice can correct a received payment.';
    END IF;
    _kind := 'RECEIVED_CORRECTED'; _org := _p.issuer_org; _other := _p.payer_org;
    INSERT INTO invoice_payment_events(invoice_id, event_type, actor_user_id, actor_org_id, payment_date, method, reference, note, reason)
    VALUES (_invoice_id, _kind, auth.uid(), _org, _inv.paid_at, _inv.payment_method, _inv.payment_reference, _inv.payment_note, _why);
    PERFORM set_config('app.invoice_payment_rpc', 'on', true);
    UPDATE invoices SET status = 'APPROVED', paid_at = NULL, paid_by = NULL,
      payment_method = NULL, payment_reference = NULL, payment_note = NULL
    WHERE id = _invoice_id;
    PERFORM set_config('app.invoice_payment_rpc', 'off', true);
  ELSIF _inv.status = 'APPROVED' AND _inv.payment_sent_at IS NOT NULL THEN
    IF _p.payer_org IS NOT NULL AND user_in_org(auth.uid(), _p.payer_org) THEN _org := _p.payer_org;
    ELSIF _p.payer_org_alt IS NOT NULL AND user_in_org(auth.uid(), _p.payer_org_alt) THEN _org := _p.payer_org_alt;
    ELSE RAISE EXCEPTION 'Only the company that recorded the payment sent can correct it.';
    END IF;
    _kind := 'SENT_CORRECTED'; _other := _p.issuer_org;
    INSERT INTO invoice_payment_events(invoice_id, event_type, actor_user_id, actor_org_id, payment_date, method, reference, note, reason)
    VALUES (_invoice_id, _kind, auth.uid(), _org, _inv.payment_sent_at, _inv.payment_sent_method, _inv.payment_sent_reference, _inv.payment_sent_note, _why);
    PERFORM set_config('app.invoice_payment_rpc', 'on', true);
    UPDATE invoices SET payment_sent_at = NULL, payment_sent_by = NULL,
      payment_sent_method = NULL, payment_sent_reference = NULL, payment_sent_note = NULL
    WHERE id = _invoice_id;
    PERFORM set_config('app.invoice_payment_rpc', 'off', true);
  ELSE
    RAISE EXCEPTION 'There is no recorded payment to correct on this invoice.';
  END IF;

  BEGIN
    IF _kind = 'SENT_CORRECTED' THEN
      SELECT * INTO _actor FROM public.get_actor_info();
      INSERT INTO project_activity(project_id, activity_type, description, actor_user_id, actor_name, actor_company, metadata)
      VALUES (_inv.project_id, 'INVOICE_PAYMENT_CORRECTED', format('Payment sent removed from invoice %s', _inv.invoice_number),
        auth.uid(), _actor.actor_name, _actor.actor_company,
        jsonb_build_object('invoice_id', _inv.id, 'invoice_number', _inv.invoice_number, 'reason', _why));
    END IF;
    IF _other IS NOT NULL THEN
      INSERT INTO notifications(recipient_org_id, type, title, body, entity_type, entity_id, action_url)
      VALUES (_other, 'INVOICE_PAYMENT_CORRECTED', 'Payment corrected: ' || _inv.invoice_number,
        COALESCE((SELECT name FROM organizations WHERE id = _org), 'The other company') ||
          CASE WHEN _kind = 'RECEIVED_CORRECTED' THEN ' removed the payment received. The invoice is unpaid again. Reason: '
               ELSE ' removed the payment sent. Reason: ' END || _why,
        'INVOICE', _inv.id, '/project/' || _inv.project_id || '/invoices?invoice=' || _inv.id);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Payment correction alert failed for invoice %: %', _inv.id, SQLERRM;
  END;
  RETURN _kind;
END $$;

REVOKE ALL ON FUNCTION public.record_invoice_payment_sent(uuid, date, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.confirm_invoice_payment_received(uuid, date, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.correct_invoice_payment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_invoice_payment_sent(uuid, date, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_invoice_payment_received(uuid, date, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.correct_invoice_payment(uuid, text) TO authenticated;

-- Paid alert goes to the company that did not record it, for contract and supplier invoices alike.
CREATE OR REPLACE FUNCTION public.notify_invoice_paid()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _p record; _by_issuer boolean; _to uuid; _from uuid;
BEGIN
  IF NEW.status <> 'PAID' OR OLD.status = 'PAID' THEN RETURN NEW; END IF;
  SELECT * INTO _p FROM _invoice_payment_parties(NEW.id);
  IF _p.issuer_org IS NULL OR _p.payer_org IS NULL THEN RETURN NEW; END IF;
  _by_issuer := auth.uid() IS NOT NULL AND user_in_org(auth.uid(), _p.issuer_org);
  IF _by_issuer THEN _to := _p.payer_org; _from := _p.issuer_org;
  ELSE _to := _p.issuer_org; _from := _p.payer_org; END IF;
  BEGIN
    INSERT INTO notifications (recipient_org_id, type, title, body, entity_type, entity_id, action_url)
    VALUES (_to, 'INVOICE_PAID',
      CASE WHEN _by_issuer THEN 'Payment confirmed: ' ELSE 'Payment received: ' END || NEW.invoice_number,
      COALESCE((SELECT name FROM organizations WHERE id = _from), 'The other company') ||
        CASE WHEN _by_issuer THEN ' confirmed receiving payment of $' ELSE ' recorded payment of $' END ||
        to_char(ROUND(NEW.total_amount::numeric, 2), 'FM999,999,990.00') || ' on invoice "' || NEW.invoice_number || '"',
      'INVOICE', NEW.id, '/project/' || NEW.project_id || '/invoices?invoice=' || NEW.id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Invoice payment alert failed for invoice %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.log_invoice_status_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _actor record; _desc text; _type text;
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    SELECT * INTO _actor FROM public.get_actor_info();
    CASE NEW.status
      WHEN 'SUBMITTED' THEN _type := 'INVOICE_SUBMITTED';
      WHEN 'APPROVED' THEN _type := 'INVOICE_APPROVED';
      WHEN 'REJECTED' THEN _type := 'INVOICE_REJECTED';
      WHEN 'PAID' THEN _type := 'INVOICE_PAID';
      ELSE _type := 'STATUS_CHANGED';
    END CASE;
    _desc := format('Invoice %s %s', NEW.invoice_number, lower(NEW.status));
    IF OLD.status = 'PAID' AND NEW.status = 'APPROVED' THEN
      _type := 'INVOICE_PAYMENT_CORRECTED';
      _desc := format('Payment received removed from invoice %s; unpaid again', NEW.invoice_number);
    ELSIF NEW.status = 'PAID' THEN
      _desc := format('Payment received confirmed on invoice %s', NEW.invoice_number);
    END IF;
    INSERT INTO project_activity (project_id, activity_type, description, actor_user_id, actor_name, actor_company, metadata)
    VALUES (NEW.project_id, _type, _desc, auth.uid(), _actor.actor_name, _actor.actor_company,
      jsonb_build_object('invoice_id', NEW.id, 'invoice_number', NEW.invoice_number, 'old_status', OLD.status, 'new_status', NEW.status));
  END IF;
  RETURN NEW;
END $$;