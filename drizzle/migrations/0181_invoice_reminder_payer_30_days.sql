CREATE OR REPLACE FUNCTION public.invoice_payment_reminders_due(
  _now timestamptz DEFAULT now(),
  _payer_days integer DEFAULT 30,
  _confirm_days integer DEFAULT 3,
  _repeat_days integer DEFAULT 7,
  _max_reminders integer DEFAULT NULL)
RETURNS TABLE(invoice_id uuid, kind text, recipient_org uuid, other_org uuid, waiting_since timestamptz, reminders_sent integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH base AS (
    SELECT i.id, i.approved_at, i.payment_sent_at, p.issuer_org, p.payer_org,
      (SELECT max(e.created_at) FROM invoice_payment_events e WHERE e.invoice_id = i.id) AS last_event
    FROM invoices i
    JOIN projects pr ON pr.id = i.project_id
    CROSS JOIN LATERAL _invoice_payment_parties(i.id) p
    WHERE i.status = 'APPROVED'
      AND COALESCE(i.total_amount, 0) > 0
      AND COALESCE(pr.is_practice, false) = false
      AND pr.status::text <> 'archived'
  ), waiting AS (
    SELECT b.id,
      CASE WHEN b.payment_sent_at IS NULL THEN 'PAY' ELSE 'CONFIRM' END AS kind,
      CASE WHEN b.payment_sent_at IS NULL THEN b.payer_org ELSE b.issuer_org END AS recipient,
      CASE WHEN b.payment_sent_at IS NULL THEN b.issuer_org ELSE b.payer_org END AS other,
      CASE WHEN b.payment_sent_at IS NULL THEN GREATEST(b.approved_at, b.last_event)
           ELSE COALESCE(b.last_event, b.payment_sent_at) END AS since
    FROM base b
  )
  SELECT w.id, w.kind, w.recipient, w.other, w.since, r.n
  FROM waiting w
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS n, max(x.sent_at) AS last
    FROM invoice_payment_reminders x
    WHERE x.invoice_id = w.id AND x.kind = w.kind AND x.sent_at >= w.since
  ) r
  WHERE w.recipient IS NOT NULL
    AND w.since IS NOT NULL
    AND (w.since AT TIME ZONE 'America/Denver')::date
        <= (_now AT TIME ZONE 'America/Denver')::date - CASE WHEN w.kind = 'PAY' THEN _payer_days ELSE _confirm_days END
    AND (r.last IS NULL
         OR (r.last AT TIME ZONE 'America/Denver')::date <= (_now AT TIME ZONE 'America/Denver')::date - _repeat_days)
    AND (_max_reminders IS NULL OR r.n < _max_reminders)
$$;
REVOKE ALL ON FUNCTION public.invoice_payment_reminders_due(timestamptz, integer, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invoice_payment_reminders_due(timestamptz, integer, integer, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.send_invoice_payment_reminders(
  _payer_days integer DEFAULT 30,
  _confirm_days integer DEFAULT 3,
  _repeat_days integer DEFAULT 7,
  _max_reminders integer DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  r record;
  sent integer := 0;
  amount text;
  other_name text;
BEGIN
  FOR r IN
    SELECT d.*, i.invoice_number, i.total_amount, i.project_id, i.approved_at, i.payment_sent_at
    FROM public.invoice_payment_reminders_due(now(), _payer_days, _confirm_days, _repeat_days, _max_reminders) d
    JOIN public.invoices i ON i.id = d.invoice_id
    ORDER BY d.waiting_since
  LOOP
    BEGIN
      amount := '$' || to_char(ROUND(r.total_amount::numeric, 2), 'FM999,999,990.00');
      SELECT name INTO other_name FROM public.organizations WHERE id = r.other_org;
      IF r.kind = 'PAY' THEN
        INSERT INTO public.notifications (recipient_org_id, type, title, body, entity_type, entity_id, action_url)
        VALUES (r.recipient_org, 'INVOICE_PAYMENT_REMINDER', 'Payment reminder: ' || r.invoice_number,
          COALESCE(other_name, 'The issuing company') || ' is waiting on payment of ' || amount || ' for invoice ' || r.invoice_number ||
            ', approved on ' || to_char(r.approved_at AT TIME ZONE 'America/Denver', 'Mon FMDD') ||
            '. Record the payment once it is sent.',
          'INVOICE', r.invoice_id, '/project/' || r.project_id || '/invoices?invoice=' || r.invoice_id);
      ELSE
        INSERT INTO public.notifications (recipient_org_id, type, title, body, entity_type, entity_id, action_url)
        VALUES (r.recipient_org, 'INVOICE_CONFIRM_REMINDER', 'Confirm payment: ' || r.invoice_number,
          COALESCE(other_name, 'Your client') || ' recorded a payment of ' || amount || ' sent on ' ||
            to_char(r.payment_sent_at AT TIME ZONE 'UTC', 'Mon FMDD') || ' for invoice ' || r.invoice_number ||
            '. Confirm it once you receive it so the invoice is marked paid.',
          'INVOICE', r.invoice_id, '/project/' || r.project_id || '/invoices?invoice=' || r.invoice_id);
      END IF;
      INSERT INTO public.invoice_payment_reminders (invoice_id, kind, recipient_org_id)
      VALUES (r.invoice_id, r.kind, r.recipient_org);
      sent := sent + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Invoice reminder failed for invoice %: %', r.invoice_id, SQLERRM;
    END;
  END LOOP;
  RETURN sent;
END $$;
REVOKE ALL ON FUNCTION public.send_invoice_payment_reminders(integer, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_invoice_payment_reminders(integer, integer, integer, integer) TO service_role;
