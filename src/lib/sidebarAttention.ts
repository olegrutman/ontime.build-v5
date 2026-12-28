import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

/**
 * How many things wait in each project section, keyed by the section's route. Read as the caller, so
 * each company counts only what it may see; the website's sidebar and the phone's project menu share it.
 */
export async function loadSidebarAttention(
  db: SupabaseClient<Database>,
  projectId: string,
  currentOrgId: string | null | undefined,
): Promise<Record<string, number>> {
  // CO attention = COs submitted for review UNION active FC input requests.
  // Fetch ids (not head counts) so the two sets can be unioned without
  // double-counting a CO that is both submitted and input-requested.
  const collabPromise = currentOrgId
    ? db.from('change_order_collaborators')
        .select('co_id, change_orders!inner(id, status)')
        .eq('organization_id', currentOrgId)
        .eq('status', 'active')
        .eq('change_orders.project_id', projectId)
    : Promise.resolve({ data: [] as any[] });

  // Supplier estimates waiting on the buyer's approval. Suppliers author
  // them, so their own submissions must not badge their nav.
  const estimatePromise = currentOrgId
    ? db.from('supplier_estimates').select('id, supplier_org_id')
        .eq('project_id', projectId).eq('status', 'SUBMITTED')
    : Promise.resolve({ data: [] as any[] });

  const [coRes, collabRes, invRes, poSubmittedRes, poPendingRes, rfiRes, bcRes, rfiNewRes, estRes] = await Promise.all([
    db.from('change_orders').select('id')
      .eq('project_id', projectId).eq('status', 'SUBMITTED'),
    collabPromise,
    db.from('invoices').select('id', { count: 'exact', head: true })
      .eq('project_id', projectId).eq('status', 'SUBMITTED'),
    db.from('purchase_orders').select('id', { count: 'exact', head: true })
      .eq('project_id', projectId).eq('status', 'SUBMITTED'),
    db.from('purchase_orders').select('id', { count: 'exact', head: true })
      .eq('project_id', projectId).in('status', ['ORDERED', 'READY_FOR_DELIVERY']),
    db.from('project_rfis').select('id', { count: 'exact', head: true })
      .eq('project_id', projectId).in('status', ['open', 'in_review']),
    db.from('backcharges').select('id', { count: 'exact', head: true })
      .eq('project_id', projectId).eq('status', 'pending'),
    db.from('rfis').select('id', { count: 'exact', head: true })
      .eq('project_id', projectId).eq('status', 'open'),
    estimatePromise,
  ]);

  const coIds = new Set((coRes.data || []).map((r: any) => r.id));
  for (const c of (collabRes.data || []) as any[]) {
    const co = c.change_orders;
    if (co && !['approved', 'completed', 'contracted', 'rejected'].includes((co.status || '').toLowerCase())) {
      coIds.add(c.co_id);
    }
  }

  const result: Record<string, number> = {};
  if (coIds.size > 0) result['change-orders'] = coIds.size;
  if (invRes.count && invRes.count > 0) result['invoices'] = invRes.count;
  // Combine SUBMITTED POs (need pricing) + ORDERED/READY (pending delivery)
  const poTotal = (poSubmittedRes.count || 0) + (poPendingRes.count || 0);
  if (poTotal > 0) result['purchase-orders'] = poTotal;
  const rfiTotal = (rfiRes.count || 0) + (rfiNewRes.count || 0);
  if (rfiTotal > 0) result['rfis'] = rfiTotal;
  if (bcRes.count && bcRes.count > 0) result['backcharges'] = bcRes.count;
  const pendingEstimates = ((estRes as any).data || []).filter(
    (e: any) => e.supplier_org_id !== currentOrgId
  ).length;
  if (pendingEstimates > 0) result['estimates'] = pendingEstimates;
  return result;
}
