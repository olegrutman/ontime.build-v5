import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { cleanTitle, fallbackPackageTitle } from '@/lib/coTitle';

/** One scope line the AI read out of a described change. */
export interface AiIntakeLine {
  order: number;
  title: string;
  problem: string;
  catalog_slug: string | null;
  catalog_name: string | null;
  scenario_id: string | null;
  location_hint: string | null;
  qty: number | null;
  unit: string | null;
  group_key: string | null;
  confidence: number;
  reasoning?: string | undefined;
}

export function linesFromIntake(row: { output_json?: any } | null | undefined): AiIntakeLine[] {
  const raw = row?.output_json?.lines;
  if (!Array.isArray(raw)) return [];
  return raw.map((l: any, i: number) => ({
    order: l.order ?? i + 1,
    title: l.title ?? '',
    problem: l.problem ?? '',
    catalog_slug: l.catalog_slug ?? null,
    catalog_name: l.catalog_name ?? null,
    scenario_id: l.scenario_id ?? null,
    location_hint: l.location_hint ?? null,
    qty: l.qty ?? null,
    unit: l.unit ?? null,
    group_key: l.group_key ?? null,
    confidence: l.confidence ?? 0.7,
    reasoning: l.reasoning,
  }));
}

export interface SaveIntakeOrderArgs {
  projectId: string;
  orgId: string;
  userId: string;
  role: 'GC' | 'TC' | 'FC';
  coNumber: string;
  orderTitle: string;
  isWO: boolean;
  pricingType: 'fixed' | 'tm' | 'nte';
  assignedOrgId: string;
  intakeId: string;
  /** What the person described, kept on the order as its problem summary. */
  text: string;
  /** Saved only when the order differs from the project contract's default. */
  materialOverride: 'GC' | 'TC' | null;
  equipmentOverride: 'GC' | 'TC' | null;
  lines: AiIntakeLine[];
}

/**
 * Saves a described change as a draft order with its scope lines and marks the AI draft used.
 * Shared by the website's Describe the work screen and the phone's, so both save the same record.
 */
export async function saveIntakeOrder(client: SupabaseClient<Database>, args: SaveIntakeOrderArgs): Promise<string> {
  const { data: co, error: coErr } = await client
    .from('change_orders')
    .insert({
      project_id: args.projectId,
      org_id: args.orgId,
      created_by_user_id: args.userId,
      created_by_role: args.role,
      co_number: args.coNumber,
      title: cleanTitle(args.orderTitle) || fallbackPackageTitle(args.lines),
      status: 'draft',
      pricing_type: args.isWO ? 'tm' : args.pricingType,
      assigned_to_org_id: args.assignedOrgId,
      entry_source: 'ai_intake',
      ai_intake_id: args.intakeId,
      problem_summary: args.text.slice(0, 4000),
      document_type: args.isWO ? 'WO' : 'CO',
      co_material_responsible_override: args.materialOverride,
      co_equipment_responsible_override: args.equipmentOverride,
    })
    .select('id')
    .single();
  if (coErr) throw coErr;

  const lineRows = args.lines.map((l, idx) => ({
    co_id: co.id,
    org_id: args.orgId,
    created_by_role: args.role,
    item_name: l.title,
    unit: l.unit ?? 'EA',
    qty: l.qty ?? null,
    sort_order: idx,
    description: l.problem || null,
    location_tag: l.location_hint,
    source: 'ai_split' as const,
    scenario_id: l.scenario_id,
    group_key: l.group_key,
  }));

  const { error: liErr } = await client.from('co_line_items').insert(lineRows);
  if (liErr) throw liErr;

  await client
    .from('co_ai_intakes')
    .update({ status: 'finalized', finalized_co_id: co.id })
    .eq('id', args.intakeId);

  return co.id;
}
