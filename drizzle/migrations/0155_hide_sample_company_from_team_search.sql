-- Sample companies exist only inside practice projects; they must never be offered as a team member for a real project.
CREATE OR REPLACE VIEW public.connected_team_target_directory WITH (security_barrier = true) AS
 SELECT o.id AS org_id,
    o.name AS org_name,
    (o.type)::text AS org_type,
    o.trade AS org_trade,
    contact.user_id AS contact_user_id,
    contact.full_name AS contact_name,
    contact.email AS contact_email,
        CASE
            WHEN (NULLIF(TRIM(BOTH FROM (o.address ->> 'city'::text)), ''::text) IS NOT NULL) THEN concat_ws(', '::text, NULLIF(TRIM(BOTH FROM (o.address ->> 'city'::text)), ''::text), NULLIF(TRIM(BOTH FROM (o.address ->> 'state'::text)), ''::text))
            ELSE NULL::text
        END AS city_state
   FROM (organizations o
     LEFT JOIN LATERAL ( SELECT p.user_id,
            p.full_name,
            p.email
           FROM (user_org_roles uor
             JOIN profiles p ON ((p.user_id = uor.user_id)))
          WHERE ((uor.organization_id = o.id) AND (uor.is_admin = true))
          ORDER BY uor.created_at
         LIMIT 1) contact ON (true))
  WHERE (o.is_sample = false) AND (EXISTS ( SELECT 1
           FROM user_org_roles mine
          WHERE ((mine.user_id = auth.uid()) AND ((mine.organization_id = o.id) OR (EXISTS ( SELECT 1
                   FROM trusted_partners tp
                  WHERE (((tp.organization_id = mine.organization_id) AND (tp.partner_org_id = o.id)) OR ((tp.partner_org_id = mine.organization_id) AND (tp.organization_id = o.id))))) OR (EXISTS ( SELECT 1
                   FROM (project_participants mine_pp
                     JOIN project_participants their_pp ON ((their_pp.project_id = mine_pp.project_id)))
                  WHERE ((mine_pp.organization_id = mine.organization_id) AND (their_pp.organization_id = o.id) AND (mine_pp.invite_status = 'ACCEPTED'::text) AND (their_pp.invite_status = 'ACCEPTED'::text))))))));
