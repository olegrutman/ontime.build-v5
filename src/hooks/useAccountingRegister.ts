import { invoiceDetailHref } from '@/lib/invoiceNavigation';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { RegisterKind, RegisterRow } from '@/lib/accountingRegister';

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

async function namesFor(table: 'projects' | 'organizations', ids: string[]) {
  const map = new Map<string, string>();
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return map;
  const { data } = await supabase.from(table).select('id, name').in('id', unique);
  (data || []).forEach((r: any) => map.set(r.id, r.name));
  return map;
}

async function loadInvoices(orgId: string): Promise<RegisterRow[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('id, invoice_number, status, subtotal, retainage_amount, total_amount, billing_period_start, billing_period_end, created_at, submitted_at, approved_at, paid_at, project_id, contract_id, po_id')
    .order('created_at', { ascending: false })
    .limit(2000);
  if (error) throw error;
  const inv = data || [];
  const contractIds = [...new Set(inv.map(i => i.contract_id).filter(Boolean))] as string[];
  const poIds = [...new Set(inv.map(i => i.po_id).filter(Boolean))] as string[];
  const [{ data: contracts }, { data: pos }] = await Promise.all([
    contractIds.length ? supabase.from('project_contracts').select('id, from_org_id, to_org_id').in('id', contractIds) : Promise.resolve({ data: [] as any[] }),
    poIds.length ? supabase.from('purchase_orders').select('id, pricing_owner_org_id, supplier:suppliers!purchase_orders_supplier_id_fkey(organization_id, name)').in('id', poIds) : Promise.resolve({ data: [] as any[] }),
  ]);
  const cMap = new Map((contracts || []).map((c: any) => [c.id, c]));
  const pMap = new Map((pos || []).map((p: any) => [p.id, p]));
  const rows: Array<RegisterRow & { _other?: string | undefined; _otherName?: string | undefined }> = [];
  for (const i of inv) {
    let direction: RegisterRow['direction'] | null = null;
    let other: string | undefined; let otherName: string | undefined;
    const c = i.contract_id ? cMap.get(i.contract_id) : null;
    const p = i.po_id ? pMap.get(i.po_id) : null;
    if (c) {
      if (c.from_org_id === orgId) { direction = 'Sent'; other = c.to_org_id; }
      else if (c.to_org_id === orgId) { direction = 'Received'; other = c.from_org_id; }
    } else if (p) {
      if (p.supplier?.organization_id === orgId) { direction = 'Sent'; other = p.pricing_owner_org_id; }
      else if (p.pricing_owner_org_id === orgId) { direction = 'Received'; otherName = p.supplier?.name; }
    }
    if (!direction) continue; // only invoices this company sent or received
    const period = i.billing_period_start && i.billing_period_end ? `Billing ${i.billing_period_start} – ${i.billing_period_end}` : '';
    rows.push({
      id: i.id, kind: 'invoices', number: i.invoice_number || '—', description: period,
      projectId: i.project_id, projectName: '', counterparty: otherName || '', direction, status: i.status,
      net: num(i.subtotal), tax: null, total: num(i.total_amount),
      dates: { created: i.created_at, submitted: i.submitted_at, approved: i.approved_at, paid: i.paid_at },
      href: invoiceDetailHref(i.project_id, i.id), _other: other,
    });
  }
  const [projects, orgs] = await Promise.all([
    namesFor('projects', rows.map(r => r.projectId)),
    namesFor('organizations', rows.map(r => r._other || '')),
  ]);
  return rows.map(({ _other, _otherName, ...r }) => ({
    ...r, projectName: projects.get(r.projectId) || 'Project', counterparty: r.counterparty || (_other ? orgs.get(_other) || '' : ''),
  }));
}

async function loadOrders(orgId: string, showAmounts: boolean): Promise<RegisterRow[]> {
  const { data, error } = await supabase
    .from('change_orders')
    .select('id, co_number, title, status, document_type, pricing_type, project_id, org_id, assigned_to_org_id, created_at, submitted_at, approved_at, approved_amount, tc_submitted_price, total_tax')
    .order('created_at', { ascending: false })
    .limit(2000);
  if (error) throw error;
  const cos = (data || []).filter(c => c.org_id === orgId || c.assigned_to_org_id === orgId);
  const [projects, orgs] = await Promise.all([
    namesFor('projects', cos.map(c => c.project_id)),
    namesFor('organizations', cos.map(c => (c.org_id === orgId ? c.assigned_to_org_id : c.org_id) || '')),
  ]);
  return cos.map(c => {
    const otherId = c.org_id === orgId ? c.assigned_to_org_id : c.org_id;
    const total = showAmounts ? num(c.approved_amount ?? c.tc_submitted_price) : null;
    const isWO = c.document_type === 'WO';
    const pricing = c.pricing_type === 'tm' ? 'T&M' : c.pricing_type === 'nte' ? 'NTE' : c.pricing_type ? 'Fixed' : '';
    return {
      id: c.id, kind: 'orders' as RegisterKind, number: c.co_number || '—',
      description: [isWO ? 'Work order' : 'Change order', pricing, c.title].filter(Boolean).join(' · '),
      projectId: c.project_id, projectName: projects.get(c.project_id) || 'Project',
      counterparty: otherId ? orgs.get(otherId) || '' : '',
      direction: (c.org_id === orgId ? 'Sent' : 'Received') as RegisterRow['direction'],
      status: c.status, net: total, tax: showAmounts ? num(c.total_tax) : null, total,
      dates: { created: c.created_at, submitted: c.submitted_at, approved: c.approved_at },
      href: `/project/${c.project_id}/change-orders/${c.id}`,
    };
  });
}

async function loadPOs(orgId: string): Promise<RegisterRow[]> {
  const { data, error } = await supabase
    .from('purchase_orders')
    .select('id, po_number, po_name, status, project_id, organization_id, pricing_owner_org_id, created_by_org_id, created_at, sent_at, approved_at, delivered_at, po_subtotal_total, po_tax_total, po_total, supplier:suppliers!purchase_orders_supplier_id_fkey(organization_id, name)')
    .order('created_at', { ascending: false })
    .limit(2000);
  if (error) throw error;
  const pos = (data || []).filter((p: any) => p.supplier?.organization_id === orgId || p.organization_id === orgId || p.pricing_owner_org_id === orgId || p.created_by_org_id === orgId);
  const buyerIds = pos.map((p: any) => p.pricing_owner_org_id || p.organization_id || '');
  const [projects, orgs] = await Promise.all([namesFor('projects', pos.map((p: any) => p.project_id)), namesFor('organizations', buyerIds)]);
  return pos.map((p: any) => {
    const isSupplier = p.supplier?.organization_id === orgId;
    const buyer = p.pricing_owner_org_id || p.organization_id;
    // Supplier pricing is shown only to the supplier and the company that pays for materials.
    const canSeePrice = isSupplier || p.pricing_owner_org_id === orgId;
    return {
      id: p.id, kind: 'purchase-orders' as RegisterKind, number: p.po_number || '—', description: p.po_name || '',
      projectId: p.project_id, projectName: projects.get(p.project_id) || 'Project',
      counterparty: isSupplier ? orgs.get(buyer) || '' : p.supplier?.name || '',
      direction: (isSupplier ? 'Received' : 'Sent') as RegisterRow['direction'], status: String(p.status),
      net: canSeePrice ? num(p.po_subtotal_total) : null, tax: canSeePrice ? num(p.po_tax_total) : null, total: canSeePrice ? num(p.po_total) : null,
      dates: { created: p.created_at, submitted: p.sent_at, approved: p.approved_at, paid: p.delivered_at },
      href: `/project/${p.project_id}/purchase-orders`,
    };
  });
}

export function useAccountingRegister(kind: RegisterKind, orgId: string | undefined, orgType: string | null) {
  return useQuery({
    queryKey: ['accounting-register', kind, orgId, orgType],
    enabled: !!orgId,
    staleTime: 60_000,
    queryFn: () => {
      if (kind === 'invoices') return loadInvoices(orgId!);
      if (kind === 'orders') return loadOrders(orgId!, orgType === 'GC' || orgType === 'TC');
      return loadPOs(orgId!);
    },
  });
}
