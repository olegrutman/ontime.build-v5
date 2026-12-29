// Field Report reads and draft saves that take the caller's database client, so the website's screens and the
// phone's routes run the same queries under the same row policies.
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildFieldRegister, type RegisterItem, type RegisterReport } from '@/lib/fieldReportView';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any>;

// Read every authorized page, not only the API's first 1,000 rows.
async function allRows(db: Db, table: 'field_reports' | 'field_report_items' | 'field_report_photos', projectId: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await db.from(table).select('*').eq('project_id', projectId).order('id').range(start, start + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if ((data || []).length < 1000) return rows;
  }
}

export interface FieldPair { from_org_id: string; to_org_id: string }

/** A project's Field Reports as one company may see them, with who it reports to when it reports at all. */
export async function loadFieldReportRegister(db: Db, input: { projectId: string; orgIds: string[]; crewIds: string[] }) {
  const { projectId, orgIds, crewIds } = input;
  const [headers, sourceItems, photos] = await Promise.all([allRows(db, 'field_reports', projectId), allRows(db, 'field_report_items', projectId), allRows(db, 'field_report_photos', projectId)]);
  const { reports, items } = buildFieldRegister(headers as RegisterReport[], sourceItems as RegisterItem[], orgIds);
  const companyIds = [...new Set(reports.flatMap((report) => [report.crew_org_id, report.reviewer_org_id]).filter(Boolean))];
  const { data: companies, error: companyError } = companyIds.length ? await db.from('organizations').select('id,name').in('id', companyIds) : { data: [], error: null };
  if (companyError) throw companyError;
  const { data: contracts, error: contractError } = crewIds.length ? await db.from('project_contracts').select('from_org_id,to_org_id').eq('project_id', projectId).in('from_org_id', crewIds) : { data: [], error: null };
  if (contractError) throw contractError;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pair = ((contracts || []) as any[]).find((contract) => contract.to_org_id) as FieldPair | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { reports: reports as any[], items: items as any[], photos: photos as any[], companies: (companies || []) as { id: string; name: string }[], pair };
}

/** Starts the day's draft for the reporting company and returns its id. */
export async function startFieldReportWith(db: Db, input: { projectId: string; pair: FieldPair; date: string; userId: string }) {
  const { data, error } = await db.from('field_reports').insert({ project_id: input.projectId, crew_org_id: input.pair.from_org_id, reviewer_org_id: input.pair.to_org_id, report_date: input.date, created_by: input.userId, status: 'draft' }).select('id').single();
  if (error) throw error;
  return data.id as string;
}

interface DraftReport { id: string; project_id: string; crew_org_id: string; reviewer_org_id: string; transcript?: string | null | undefined }

export interface FieldItemEntry { kind: string; description: string; location?: string | null | undefined; quantity?: number | null | undefined; unit?: string | null | undefined }

/** Adds one hand-written item to a draft report. */
export async function addFieldItemWith(db: Db, report: DraftReport, entry: FieldItemEntry, userId: string | undefined) {
  const { error } = await db.from('field_report_items').insert({
    report_id: report.id, project_id: report.project_id, crew_org_id: report.crew_org_id, reviewer_org_id: report.reviewer_org_id,
    kind: entry.kind, description: entry.description.trim(), location: entry.location?.trim() || null, quantity: entry.quantity ?? null, unit: entry.unit?.trim() || null,
    created_by: userId, status: 'draft',
  });
  if (error) throw error;
}

export interface SortedFieldItem extends FieldItemEntry { material_context?: unknown }

/**
 * Sends the draft's typed update and voice note to the sorter and saves what it finds as draft items.
 * A new sort replaces earlier automatic drafts; items typed by hand stay. Returns how many were added.
 */
export async function sortFieldReportWith(db: Db, report: DraftReport, userId: string | undefined): Promise<SortedFieldItem[]> {
  const { data, error } = await db.functions.invoke('field-report-sort', { body: { report_id: report.id } });
  let serverMsg: string | undefined = data?.error;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if (error && !serverMsg) { try { serverMsg = (await (error as any).context?.json?.())?.error; } catch { /* ignore */ } }
  if (error || serverMsg) throw new Error(serverMsg || 'Could not sort the update');
  const found = (data?.items || []) as SortedFieldItem[];
  if (data?.transcript && !report.transcript) await db.from('field_reports').update({ transcript: data.transcript }).eq('id', report.id);
  if (!found.length) return found;
  const { error: delErr } = await db.from('field_report_items').delete().eq('report_id', report.id).eq('status', 'draft').eq('ai_generated', true);
  if (delErr) throw new Error(delErr.message);
  const { error: insErr } = await db.from('field_report_items').insert(found.map((item) => ({
    report_id: report.id, project_id: report.project_id, crew_org_id: report.crew_org_id, reviewer_org_id: report.reviewer_org_id,
    kind: item.kind, description: item.description, location: item.location, quantity: item.quantity, unit: item.unit,
    material_context: item.material_context ?? {},
    created_by: userId, status: 'draft', ai_generated: true,
  })));
  if (insErr) throw new Error(insErr.message);
  return found;
}

/** What the person is told after a sort. */
export function sortedFieldItemsMessage(found: SortedFieldItem[]) {
  if (!found.length) return { title: 'No items found', description: 'Add more detail, or add items by hand.' };
  return {
    title: `${found.length} item${found.length === 1 ? '' : 's'} added`,
    description: found.some((item) => item.kind === 'material') ? 'Materials found — choose the exact product for each before submitting.' : 'Check each one. Remove anything that is wrong before submitting.',
  };
}
