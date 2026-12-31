// Saving a project's setup: answers, building details, contracts and Schedules of Values.
// Takes the caller's database client, so the website's wizard and the phone's create route save the same records.
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';
import { normalizeEquipmentResponsibility } from '@/lib/equipmentSOV';
import { SOV_PHASE_LABELS, generateContractSOVLines, type Answers, type BuildingType } from '@/lib/setupWizardRules';

type Db = SupabaseClient<Database>;

// Normalize material responsibility wizard answer to canonical code
const normalizeMaterialResponsibility = (val: any): string | null => {
    if (!val) return null;
    const s = String(val).toLowerCase();
    if (s.includes('gc') || s === 'gc') return 'GC';
    if (s.includes('tc') || s === 'tc') return 'TC';
    if (s.includes('split') || s === 'split') return 'SPLIT';
    return String(val); // pass through if already a code
  };

// Creates one contract with its Schedule of Values.
async function saveContractAndSov(
  db: Db,
  buildingType: BuildingType,
    pid: string,
    contractValue: number,
    fromRole: string,
    fromOrgId: string | null,
    toRole: string | null,
    toOrgId: string | null,
    sovName: string,
    scopeData: any,
    sovLineAnswers: Answers,
    createdByUserId?: string,
  ) {
    // Upsert contract
    const { data: newContract, error: cErr } = await db.from('project_contracts').insert({
      project_id: pid,
      contract_sum: contractValue,
      from_org_id: fromOrgId,
      from_role: fromRole,
      to_org_id: toOrgId,
      to_role: toRole!,
      trade: null,
      material_responsibility: normalizeMaterialResponsibility(sovLineAnswers["material_responsibility"]) || null,
      equipment_responsibility: normalizeEquipmentResponsibility(sovLineAnswers["equipment_responsibility"]),
      status: 'Active',
      created_by_user_id: createdByUserId || null,
    }).select('id').single();
    if (cErr) throw cErr;
    const contractId = newContract.id;

    // Create SOV
    const { data: newSov, error: sErr } = await db.from('project_sov').insert({
      project_id: pid,
      contract_id: contractId,
      sov_name: sovName,
      scope_snapshot: scopeData,
    }).select('id').single();
    if (sErr) throw sErr;
    const sovId = newSov.id;

    // Generate and insert SOV items
    const currentSovLines = generateContractSOVLines(buildingType!, { ...sovLineAnswers, contract_value: contractValue }, fromRole, toRole || '').filter(l => !l.byOthers);
    const sovItems = currentSovLines.map((line) => ({
      project_id: pid,
      sov_id: sovId,
      item_name: line.description,
      item_group: line.line_category === 'equipment' ? 'Equipment' : SOV_PHASE_LABELS[line.phase],
      line_category: line.line_category ?? 'work',
      sort_order: line.lineNumber,
      percent_of_contract: line.suggested_pct,
      value_amount: line.amount,
      scheduled_value: line.amount,
      remaining_amount: line.amount,
      source: 'template',
      scope_section_slug: line.conditionalKey,
      ai_original_pct: line.suggested_pct,
      default_enabled: true,
    }));

    if (sovItems.length > 0) {
      const { error: iErr } = await db.from('project_sov_items').insert(sovItems);
      if (iErr) throw iErr;
    }

    return { contractId, sovId };
  }

/** Saves the setup answers, building details and the contract(s) with their Schedule(s) of Values for a project. */
export async function saveProjectSetupWith(
  db: Db,
  { projectId: pid, buildingType, answers, creatorOrgId, creatorOrgType, userId }: { projectId: string; buildingType: BuildingType; answers: Answers; creatorOrgId?: string | undefined; creatorOrgType?: string | undefined; userId?: string | undefined },
) {
  const _saveContractAndSov = (...args: Parameters<typeof saveContractAndSov> extends [Db, BuildingType, ...infer Rest] ? Rest : never) => saveContractAndSov(db, buildingType, ...args);
    const isSupplier = creatorOrgType === 'SUPPLIER';
    const contractValue = typeof answers["contract_value"] === 'number' ? answers["contract_value"] : 0;
    const fcContractValue = typeof answers["fc_contract_value"] === 'number' ? answers["fc_contract_value"] : 0;
    const gcTcContractValue = typeof answers["gc_tc_contract_value"] === 'number' ? answers["gc_tc_contract_value"] : 0;
    const isTC = creatorOrgType === 'TC';

    // Suppliers don't have a setup-time contract value — strip those fields so no
    // phantom number gets persisted and picked up by downstream KPI / contract logic.
    const SUPPLIER_STRIP_KEYS = new Set(['contract_value', 'fc_contract_value', 'gc_tc_contract_value', 'material_responsibility', 'equipment_responsibility', 'equipment_budget']);

    // Save answers
    const answerRows = Object.entries(answers)
      .filter(([key, value]) => value !== null && value !== undefined && !(isSupplier && SUPPLIER_STRIP_KEYS.has(key)))
      .map(([field_key, value]) => ({
        project_id: pid,
        field_key,
        value,
        updated_at: new Date().toISOString(),
      }));
    answerRows.push({
      project_id: pid,
      field_key: 'building_type',
      value: buildingType,
      updated_at: new Date().toISOString(),
    });

    if (answerRows.length > 0) {
      const { error } = await db
        .from('project_setup_answers')
        .upsert(answerRows as any, { onConflict: 'project_id,field_key' });
      if (error) throw error;
    }

    // Update project type
    await db.from('projects').update({ project_type: buildingType }).eq('id', pid);

    // Save scope_selections as JSON blob
    const scopeData = { building_type: buildingType, ...answers };
    await db.from('project_setup_answers').upsert({
      project_id: pid,
      field_key: 'scope_selections_v2',
      value: scopeData,
      updated_at: new Date().toISOString(),
    } as any, { onConflict: 'project_id,field_key' });

    // ── Upsert project_scope_details so location picker has real data ──
    let storyNum = 1;
    if (typeof answers["stories"] === 'number') storyNum = Math.max(1, answers["stories"]);
    else if (answers["stories"] === '2-story' || answers["stories"] === '2') storyNum = 2;
    else if (answers["stories"] === '3') storyNum = 3;
    else if (answers["stories"] === 'Mix of both') storyNum = 2;

    const scopeRow: Record<string, unknown> = {
      project_id: pid,
      home_type: buildingType,
      floors: storyNum,
      stories: storyNum,
      foundation_type: answers["has_basement"] === 'yes' ? 'Basement' : null,
      basement_type: answers["has_basement"] === 'yes' ? (answers["basement_type"] as string || null) : null,
      basement_finish: answers["has_basement"] === 'yes' ? (answers["basement_type"] as string || null) : null,
      garage_type: typeof answers["garage_type"] === 'string' ? answers["garage_type"] : null,
      has_elevator: answers["has_elevator"] === 'yes' || answers["has_elevator"] === true,
      has_balconies: answers["has_balconies"] === 'yes' || answers["has_balconies"] === true,
      has_covered_porches: answers["has_covered_porches"] === 'yes' || answers["has_covered_porches"] === true,
      decking_included: answers["decking"] === 'yes' || answers["decking"] === true,
      siding_included: answers["siding"] === 'yes' || answers["siding"] === true,
      fascia_included: answers["fascia_in_scope"] === undefined ? true : answers["fascia_in_scope"] === 'yes',
      soffit_included: answers["soffit_in_scope"] === undefined ? true : answers["soffit_in_scope"] === 'yes',
      has_roof_deck: answers["roof_deck"] === 'yes' || answers["roof_deck"] === true,
      bedrooms: typeof answers["bedrooms"] === 'number' ? answers["bedrooms"] : null,
      bathrooms: typeof answers["bathrooms"] === 'number' ? answers["bathrooms"] : null,
    };

    await db.from('project_scope_details').upsert(scopeRow as any, { onConflict: 'project_id' });

    // ── Create contract(s) + SOV(s) ──
    const isGC = creatorOrgType === 'GC';

    // Suppliers skip contract/SOV creation entirely. Their contract value comes
    // from the accepted estimate sent to the material-responsible party (GC or TC).
    if (isSupplier) {
      return { contractId: '', sovId: '', fcResult: null as { contractId: string; sovId: string } | null };
    }

    let primaryResult: { contractId: string; sovId: string };

    if (isGC) {
      // GC is the CLIENT (payer). The Owner → GC contract is created by
      // FinishProjectSetup before this runs. Find it and attach the SOV to it
      // so we don't create a phantom "TC → GC" leg that double-counts revenue.
      const { data: ownerLeg } = await db
        .from('project_contracts')
        .select('id')
        .eq('project_id', pid)
        .eq('to_org_id', creatorOrgId || '')
        .eq('from_role', 'Owner')
        .maybeSingle();

      if (ownerLeg?.id) {
        // Attach SOV to the existing owner leg + persist contract_value as owner_contract_value
        await db
          .from('project_contracts')
          .update({
            owner_contract_value: contractValue,
            equipment_responsibility: normalizeEquipmentResponsibility(answers["equipment_responsibility"]),
          })
          .eq('id', ownerLeg.id);

        const { data: newSov, error: sErr } = await db.from('project_sov').insert({
          project_id: pid,
          contract_id: ownerLeg.id,
          sov_name: 'Framing SOV',
          scope_snapshot: scopeData,
          // Owner→GC SOV is the GC's internal owner-billing schedule.
          // GC owns both sides, so auto-lock so readiness can complete.
          is_locked: true,
          locked_at: new Date().toISOString(),
          locked_by: userId || null,
        }).select('id').single();
        if (sErr) throw sErr;

        const currentSovLines = generateContractSOVLines(buildingType!, { ...answers, contract_value: contractValue }, 'Owner', 'General Contractor').filter(l => !l.byOthers);
        const sovItems = currentSovLines.map((line) => ({
          project_id: pid,
          sov_id: newSov.id,
          item_name: line.description,
          item_group: line.line_category === 'equipment' ? 'Equipment' : SOV_PHASE_LABELS[line.phase],
      line_category: line.line_category ?? 'work',
          sort_order: line.lineNumber,
          percent_of_contract: line.suggested_pct,
          value_amount: line.amount,
          scheduled_value: line.amount,
          remaining_amount: line.amount,
          source: 'template',
          scope_section_slug: line.conditionalKey,
          ai_original_pct: line.suggested_pct,
          default_enabled: true,
        }));
        if (sovItems.length > 0) {
          const { error: iErr } = await db.from('project_sov_items').insert(sovItems);
          if (iErr) throw iErr;
        }
        primaryResult = { contractId: ownerLeg.id, sovId: newSov.id };
      } else {
        // No owner contract yet (skipped) — create a placeholder Owner → GC leg
        // tagged correctly so financial queries don't misroute it.
        primaryResult = await _saveContractAndSov(
          pid, 0,
          'Owner',                 // from_role: prime contract from property owner
          null,                    // from_org_id: owner is external
          'General Contractor',    // to_role: GC receives
          creatorOrgId || null,    // to_org_id: GC's org
          'Framing SOV',
          scopeData, { ...answers, contract_value: contractValue }, userId,
        );
        // Move contractValue into owner_contract_value (keep contract_sum=0)
        await db
          .from('project_contracts')
          .update({ owner_contract_value: contractValue, contract_sum: 0 })
          .eq('id', primaryResult.contractId);
      }
    } else {
      // TC (or FC) is the contractor billing upstream
      const fromRole = isTC ? 'Subcontractor' : 'Crew';
      primaryResult = await _saveContractAndSov(
        pid, contractValue,
        fromRole, creatorOrgId || null,
        'General Contractor', null,
        isTC ? 'GC → TC SOV' : 'Framing SOV',
        scopeData, answers, userId,
      );
    }

    // If TC, also create downstream FC contract + SOV
    // FC bills TC: from=FC (not yet known), to=TC (creator)
    let fcResult: { contractId: string; sovId: string } | null = null;
    if (isTC && fcContractValue > 0) {
      fcResult = await _saveContractAndSov(
        pid, fcContractValue,
        'Crew',       // from_role: FC is the contractor billing
        null,               // from_org_id: FC org not yet known
        'Subcontractor', // to_role: TC is the client paying
        creatorOrgId || null, // to_org_id: TC's org (the payer)
        'Subcontractor → Crew SOV',
        scopeData, answers, userId,
      );
    }

    // If GC, also create downstream TC contract + SOV when a value was entered.
    // TC bills GC: from=TC (invited TC org if any), to=GC (creator).
    if (isGC && gcTcContractValue > 0) {
      // Look up an invited/accepted TC participant org to attach as from_org_id.
      const { data: tcParticipant } = await db
        .from('project_participants')
        .select('organization_id')
        .eq('project_id', pid)
        .eq('role', 'TC')
        .order('invited_at', { ascending: true, nullsFirst: false })
        .limit(1)
        .maybeSingle();

      fcResult = await _saveContractAndSov(
        pid, gcTcContractValue,
        'Subcontractor',                  // from_role: TC bills GC
        tcParticipant?.organization_id || null, // from_org_id: invited TC if known
        'General Contractor',                // to_role: GC is the payer
        creatorOrgId || null,                // to_org_id: GC's org
        'Contractor → Subcontractor SOV',
        scopeData, answers, userId,
      );
    }

    return { contractId: primaryResult.contractId, sovId: primaryResult.sovId, fcResult };
}

