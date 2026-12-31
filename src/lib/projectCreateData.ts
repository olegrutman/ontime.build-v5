// Creating a project from the New Project wizard. Takes the caller's database client, so the website's wizard and
// the phone's create route save the same records and send the same invitations.
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';
import { omitUndefined } from '@/lib/omitUndefined';
import { projectTypeLabel, type ProjectDraft } from '@/lib/projectCreateRules';
import { saveProjectSetupWith } from '@/lib/projectSetupSave';
import type { OrgType } from '@/types/organization';

type Db = SupabaseClient<Database>;

export interface ProjectCreator {
  userId: string;
  org: { id: string; name: string; type: OrgType; trade?: string | null | undefined };
  profile: { email?: string | null | undefined; full_name?: string | null | undefined; first_name?: string | null | undefined } | null;
}

/** Creates the project, the creator's place on it, its building details or setup records, and invites the team. */
export async function createProjectWith(db: Db, creator: ProjectCreator, draft: ProjectDraft): Promise<{ projectId: string; buildingInfoSaved: boolean }> {
  const { basics, team, selfPerform, contractMode, tmScope } = draft;
  const currentOrg = creator.org;
  const isSupplier = currentOrg.type === 'SUPPLIER';
  const isTM = contractMode === 'tm';

  const { data: project, error: projErr } = await db
    .from('projects')
    .insert({
      name: basics.name,
      project_type: projectTypeLabel(draft, currentOrg.type),
      address: { street: basics.address } as any,
      city: basics.city,
      state: basics.state,
      zip: basics.zip,
      start_date: basics.startDate || null,
      created_by: creator.userId,
      created_by_org_id: currentOrg.id,
      organization_id: currentOrg.id,
      status: (isTM || isSupplier) ? 'active' : 'setup',
      contract_mode: contractMode,
    })
    .select('id')
    .single();

  if (projErr) throw projErr;
  const pid = project.id;

  const roleLabel = currentOrg.type === 'GC' ? 'General Contractor'
    : currentOrg.type === 'TC' ? 'Subcontractor'
    : currentOrg.type === 'FC' ? 'Crew'
    : 'Supplier';

  await Promise.all([
    db.from('project_participants').insert({
      project_id: pid,
      organization_id: currentOrg.id,
      role: currentOrg.type as any,
      invite_status: 'ACCEPTED',
      invited_by: creator.userId,
      // Remodel/T&M default for who supplies materials; copied onto the
      // auto-created work-order contract. "Split" stays undecided per order.
      ...(isTM && tmScope.materialResponsibility !== 'SPLIT'
        ? { material_responsibility: tmScope.materialResponsibility }
        : {}),
    }),
    db.from('project_team').insert({
      project_id: pid,
      org_id: currentOrg.id,
      user_id: creator.userId,
      role: roleLabel,
      trade: currentOrg.type === 'TC' || currentOrg.type === 'FC' ? (currentOrg.trade ?? null) : null,
      invited_email: creator.profile?.email || '',
      invited_name: creator.profile?.full_name || creator.profile?.first_name || '',
      invited_org_name: currentOrg.name,
      invited_by_user_id: creator.userId,
      status: 'Accepted',
      is_self_performing: selfPerform,
      accepted_at: new Date().toISOString(),
    }),
  ]);

  // Save wizard answers + contract(s) + SOV(s) — skip for T&M and Supplier
  let buildingInfoSaved = true;
  if (isSupplier || isTM) {
    // Save building info to project_scope_details
    const { error: scopeErr } = await db.from('project_scope_details').insert({
      project_id: pid,
      home_type: tmScope.buildingType,
      floors: tmScope.stories,
      stories: tmScope.stories,
      foundation_type: tmScope.foundationType || null,
      basement_type: tmScope.foundationType === 'Basement' ? (tmScope.basementType || null) : null,
      basement_finish: tmScope.foundationType === 'Basement' ? (tmScope.basementFinish || null) : null,
      garage_type: tmScope.garageType,
      siding_included: tmScope.sidingIncluded,
      siding_materials: tmScope.sidingIncluded && tmScope.sidingMaterials?.length ? tmScope.sidingMaterials : null,
      total_sqft: tmScope.totalSqft || null,
    });
    if (scopeErr) {
      console.error('Failed to save scope details:', scopeErr);
      buildingInfoSaved = false;
    }
  } else {
    if (!draft.buildingType) throw new Error('No building type selected');
    await saveProjectSetupWith(db, { projectId: pid, buildingType: draft.buildingType, answers: draft.answers, creatorOrgId: currentOrg.id, creatorOrgType: currentOrg.type, userId: creator.userId });
  }

  // Save team members
  for (const member of team) {
    try {
      const { data: teamMember, error: teamErr } = await db
        .from('project_team')
        .insert(omitUndefined({
          project_id: pid,
          org_id: member.orgId || null,
          user_id: member.userId || null,
          role: member.role,
          trade: member.trade,
          trade_custom: member.tradeCustom,
          invited_email: member.contactEmail,
          invited_name: member.contactName,
          invited_org_name: member.companyName,
          invited_by_user_id: creator.userId,
          status: 'Invited',
        }))
        .select('id')
        .single();

      if (teamErr) throw teamErr;

      await db.from('project_invites').insert(omitUndefined({
        project_id: pid,
        project_team_id: teamMember.id,
        role: member.role,
        trade: member.trade,
        trade_custom: member.tradeCustom,
        invited_email: member.contactEmail,
        invited_name: member.contactName,
        invited_org_name: member.companyName,
        invited_by_user_id: creator.userId,
      }));

      // Send the branded "[Company] has invited you to Ontime.Build" email.
      // Non-fatal: the invite record exists even if email delivery fails.
      if (member.contactEmail) {
        const sent = await db.functions.invoke('send-company-invite', {
          body: { to: member.contactEmail, companyName: currentOrg.name, invitedName: member.contactName || null, projectName: basics.name || null, roleLabel: member.role },
        });
        if (sent.error) console.error('Failed to send invitation email', sent.error);
      }
    } catch (err: any) {
      console.error('Error saving team member:', err);
    }
  }

  return { projectId: pid, buildingInfoSaved };
}
