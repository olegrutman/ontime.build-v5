import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';

/*
 * The Schedule of Values reads, taking the caller's database client so the website's page and the phone's route
 * run the same queries under the same row policies.
 */

type Db = SupabaseClient<Database>;

export interface SovContractRow {
  id: string;
  project_id: string;
  from_role: string;
  to_role: string;
  trade: string | null;
  contract_sum: number;
  /** Portion of contract_sum contributed by approved change orders (billed on their own schedules). */
  co_approved_sum?: number | null | undefined;
  original_contract_sum?: number | null | undefined;
  retainage_percent: number;
  allow_mobilization_line_item: boolean;
  status: string;
  to_project_team_id: string | null;
  from_org_id?: string | null | undefined;
  to_org_id?: string | null | undefined;
  from_org_name?: string | null | undefined;
  to_org_name?: string | null | undefined;
  equipment_responsibility?: 'GC' | 'TC' | 'FC' | null | undefined;
}

export interface SovRow {
  id: string;
  project_id: string;
  contract_id: string | null;
  sov_name: string | null;
  created_from_template_key: string | null;
  created_at: string;
  is_locked: boolean;
  locked_at: string | null;
  locked_by: string | null;
}

export interface SovItemRow {
  id: string;
  sov_id: string;
  project_id: string;
  sort_order: number;
  item_name: string;
  item_group: string | null;
  floor_label: string | null;
  percent_of_contract: number;
  value_amount: number;
  billed_to_date: number;
  total_billed_amount: number;
  total_completion_percent: number;
  source: 'template' | 'user';
  line_category: 'work' | 'equipment';
  created_at: string;
}

/**
 * A project's base schedules for the agreements a company is a party to (its creator sees every agreement), with
 * each schedule's lines and whether invoices have already gone out against it.
 */
export async function loadContractSovs(db: Db, projectId: string, viewer: { orgId: string | null | undefined; userId: string | null | undefined }) {
  const [contractsResult, sovsResult, projectResult] = await Promise.all([
    db
      .from('project_contracts')
      .select('*, from_org:organizations!project_contracts_from_org_id_fkey(name), to_org:organizations!project_contracts_to_org_id_fkey(name)')
      .eq('project_id', projectId),
    db.from('project_sov').select('*').eq('project_id', projectId).eq('sov_kind', 'base'),
    db.from('projects').select('created_by').eq('id', projectId).single(),
  ]);
  const isProjectCreator = !!(viewer.userId && projectResult.data?.created_by === viewer.userId);
  const contracts: SovContractRow[] = (contractsResult.data ?? [])
    .map(row => ({
      id: row.id,
      project_id: row.project_id,
      from_role: row.from_role,
      to_role: row.to_role,
      trade: row.trade,
      contract_sum: row.contract_sum as number,
      co_approved_sum: row.co_approved_sum ?? 0,
      original_contract_sum: row.original_contract_sum ?? null,
      retainage_percent: row.retainage_percent as number,
      allow_mobilization_line_item: row.allow_mobilization_line_item as boolean,
      status: row.status as string,
      to_project_team_id: row.to_project_team_id,
      from_org_id: row.from_org_id,
      to_org_id: row.to_org_id,
      from_org_name: (row.from_org as { name?: string } | null)?.name || null,
      to_org_name: (row.to_org as { name?: string } | null)?.name || null,
      equipment_responsibility: (row.equipment_responsibility ?? null) as SovContractRow['equipment_responsibility'],
    }))
    .filter(contract => isProjectCreator || contract.from_org_id === viewer.orgId || contract.to_org_id === viewer.orgId);
  const sovs = (sovsResult.data ?? []) as SovRow[];

  const items: Record<string, SovItemRow[]> = {};
  const billing: Record<string, boolean> = {};
  if (sovs.length > 0) {
    const itemsResult = await db.from('project_sov_items').select('*').in('sov_id', sovs.map(sov => sov.id)).order('sort_order');
    for (const raw of (itemsResult.data ?? []) as unknown as (SovItemRow & { scheduled_value?: number | null })[]) {
      const item = { ...raw, scheduled_value: (raw.scheduled_value || 0) > 0 ? raw.scheduled_value : raw.value_amount || 0 };
      (items[item.sov_id] ??= []).push(item);
    }
    const billingResult = await db.from('invoices').select('sov_id, status').in('sov_id', sovs.map(sov => sov.id)).in('status', ['SUBMITTED', 'APPROVED', 'PAID']);
    for (const sov of sovs) billing[sov.id] = (billingResult.data ?? []).some(invoice => invoice.sov_id === sov.id);
  }
  return { contracts, sovs, items, billing, isProjectCreator };
}

export interface CoScheduleRow {
  id: string;
  sov_name: string | null;
  contract_id: string | null;
  source_co_id: string;
  co_number: string | null;
  co_status: string | null;
  items: {
    id: string;
    item_name: string;
    item_group: string | null;
    value_amount: number;
    percent_of_contract: number;
    total_billed_amount: number;
    total_completion_percent: number;
  }[];
}

/** The schedules approved fixed-price change orders are billed on, oldest first. */
export async function loadCoSchedules(db: Db, projectId: string): Promise<CoScheduleRow[]> {
  const { data: sovs, error } = await db
    .from('project_sov')
    .select('id, sov_name, contract_id, source_co_id')
    .eq('project_id', projectId)
    .eq('sov_kind', 'change_order')
    .order('created_at');
  if (error) throw error;
  const rows = (sovs ?? []).filter(sov => !!sov.source_co_id);
  if (rows.length === 0) return [];
  const [itemsRes, ordersRes] = await Promise.all([
    db
      .from('project_sov_items')
      .select('id, sov_id, item_name, item_group, value_amount, percent_of_contract, total_billed_amount, total_completion_percent')
      .in('sov_id', rows.map(row => row.id))
      .order('sort_order'),
    db.from('change_orders').select('id, co_number, status').in('id', rows.map(row => row.source_co_id as string)),
  ]);
  const itemsBySov = new Map<string, NonNullable<typeof itemsRes.data>>();
  (itemsRes.data ?? []).forEach(item => {
    if (!item.sov_id) return;
    itemsBySov.set(item.sov_id, [...(itemsBySov.get(item.sov_id) ?? []), item]);
  });
  const orderById = new Map((ordersRes.data ?? []).map(order => [order.id, order]));
  return rows.map(row => ({
    id: row.id,
    sov_name: row.sov_name,
    contract_id: row.contract_id,
    source_co_id: row.source_co_id as string,
    co_number: orderById.get(row.source_co_id as string)?.co_number ?? null,
    co_status: orderById.get(row.source_co_id as string)?.status ?? null,
    items: (itemsBySov.get(row.id) ?? []).map(item => ({
      id: item.id,
      item_name: item.item_name,
      item_group: item.item_group,
      value_amount: Number(item.value_amount ?? 0),
      percent_of_contract: Number(item.percent_of_contract ?? 0),
      total_billed_amount: Number(item.total_billed_amount ?? 0),
      total_completion_percent: Number(item.total_completion_percent ?? 0),
    })),
  }));
}

/** Only the change-order schedules tied to an agreement the viewer can already see. */
export const visibleCoSchedules = (schedules: CoScheduleRow[], contractIds: string[]) =>
  schedules.filter(schedule => !schedule.contract_id || contractIds.includes(schedule.contract_id));
