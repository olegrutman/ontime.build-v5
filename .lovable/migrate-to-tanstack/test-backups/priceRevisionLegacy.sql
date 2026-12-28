-- Run against an isolated PostgreSQL instance; never against the app database.
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000099'::uuid $$;

CREATE TABLE public.organizations (id uuid PRIMARY KEY, type text);
CREATE TABLE public.user_org_roles (id uuid PRIMARY KEY, user_id uuid, organization_id uuid, is_admin boolean);
CREATE TABLE public.member_permissions (user_org_role_id uuid PRIMARY KEY, can_approve_invoices boolean);
CREATE TABLE public.project_contracts (
  id uuid PRIMARY KEY, project_id uuid, from_org_id uuid, to_org_id uuid,
  contract_sum numeric, co_approved_sum numeric, updated_at timestamptz
);
CREATE TABLE public.change_orders (
  id uuid PRIMARY KEY, project_id uuid, status text, assigned_to_org_id uuid, org_id uuid,
  tc_submitted_price numeric, approved_amount numeric, pricing_type text, nte_cap numeric,
  use_fc_pricing_base boolean, updated_at timestamptz
);
CREATE TABLE public.co_line_items (id uuid PRIMARY KEY, co_id uuid, approval_status text);
CREATE TABLE public.co_price_revisions (
  id uuid PRIMARY KEY, co_id uuid, from_org_id uuid, to_org_id uuid,
  previous_price numeric, proposed_price numeric, proposed_total numeric,
  status text, decided_by uuid, decided_at timestamptz
);

CREATE FUNCTION public.can_see_project(_project_id uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION public._co_target_contract_id(_project_id uuid, _org_a uuid, _org_b uuid) RETURNS uuid LANGUAGE sql AS $$
  SELECT id FROM public.project_contracts
  WHERE project_id = _project_id
    AND ((from_org_id = _org_a AND to_org_id = _org_b) OR (from_org_id = _org_b AND to_org_id = _org_a))
  ORDER BY id LIMIT 1;
$$;
-- The legacy fixed-price order's current lines already total 63,735 before approval.
-- The crew-based order still has a 31,000 previous total: 30,000 labor + 1,000 materials.
CREATE FUNCTION public.co_proposed_total(_co_id uuid) RETURNS numeric LANGUAGE sql AS $$
  SELECT CASE WHEN _co_id = '00000000-0000-0000-0000-000000000003'::uuid THEN 31000::numeric ELSE 63735::numeric END;
$$;

\ir ../../drizzle/migrations/0169_legacy_price_revision_contract_delta.sql
CREATE TRIGGER apply_accepted_price_revision AFTER UPDATE OF status ON public.co_price_revisions
FOR EACH ROW WHEN (OLD.status = 'pending' AND NEW.status = 'approved')
EXECUTE FUNCTION public.apply_accepted_co_price_revision();

INSERT INTO public.organizations VALUES
  ('00000000-0000-0000-0000-000000000100', 'TC'),
  ('00000000-0000-0000-0000-000000000200', 'GC');
INSERT INTO public.user_org_roles VALUES
  ('00000000-0000-0000-0000-000000000300', '00000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-000000000200', true);

INSERT INTO public.project_contracts VALUES
  ('00000000-0000-0000-0000-000000000501', '00000000-0000-0000-0000-000000000401', '00000000-0000-0000-0000-000000000100', '00000000-0000-0000-0000-000000000200', 68735, 68735, now()),
  ('00000000-0000-0000-0000-000000000502', '00000000-0000-0000-0000-000000000402', '00000000-0000-0000-0000-000000000100', '00000000-0000-0000-0000-000000000200', 50000, 50000, now()),
  ('00000000-0000-0000-0000-000000000503', '00000000-0000-0000-0000-000000000403', '00000000-0000-0000-0000-000000000100', '00000000-0000-0000-0000-000000000200', 31000, 31000, now());
INSERT INTO public.change_orders VALUES
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000401', 'approved', '00000000-0000-0000-0000-000000000200', '00000000-0000-0000-0000-000000000100', 68735, NULL, 'fixed', NULL, false, now()),
  ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000402', 'approved', '00000000-0000-0000-0000-000000000200', '00000000-0000-0000-0000-000000000100', 50000, 50000, 'fixed', NULL, false, now()),
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000403', 'approved', '00000000-0000-0000-0000-000000000200', '00000000-0000-0000-0000-000000000100', 30000, NULL, 'tm', NULL, true, now());
INSERT INTO public.co_price_revisions VALUES
  ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000100', '00000000-0000-0000-0000-000000000200', 68735, 63735, 63735, 'pending', NULL, NULL),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000100', '00000000-0000-0000-0000-000000000200', 50000, 52000, 52000, 'pending', NULL, NULL),
  ('00000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000100', '00000000-0000-0000-0000-000000000200', 30000, 28000, 29000, 'pending', NULL, NULL);

UPDATE public.co_price_revisions SET status = 'approved', decided_by = auth.uid(), decided_at = now()
WHERE id IN ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000013');

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.project_contracts WHERE id = '00000000-0000-0000-0000-000000000501' AND contract_sum = 63735 AND co_approved_sum = 63735) THEN
    RAISE EXCEPTION 'Legacy revision did not subtract the 5,000 price reduction';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.change_orders WHERE id = '00000000-0000-0000-0000-000000000001' AND tc_submitted_price = 63735 AND approved_amount = 63735) THEN
    RAISE EXCEPTION 'Legacy revision did not save the revised approved amount';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.project_contracts WHERE id = '00000000-0000-0000-0000-000000000502' AND contract_sum = 52000 AND co_approved_sum = 52000) THEN
    RAISE EXCEPTION 'Frozen approval revision did not add the 2,000 price increase';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.project_contracts WHERE id = '00000000-0000-0000-0000-000000000503' AND contract_sum = 29000 AND co_approved_sum = 29000) THEN
    RAISE EXCEPTION 'Crew-based revision did not preserve the material total in its baseline';
  END IF;
END $$;
