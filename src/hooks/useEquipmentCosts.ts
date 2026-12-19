import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import { CREW_EQUIPMENT_CATEGORY } from '@/lib/equipmentCost';

export type EquipmentCost = Tables<'actual_cost_entries'>;
const BUCKET = 'equipment-invoices';

export interface NewEquipmentCost {
  vendor: string;
  description: string;
  invoiceNumber: string;
  entryDate: string;
  rentalStart: string;
  rentalEnd: string;
  amount: number;
  file: File | null;
}

/** One save path for manual project entries and reviewed AI invoice uploads. */
export async function saveEquipmentCost(v: NewEquipmentCost & { orgId: string; projectId: string; userId: string; isCrew: boolean }) {
  let path: string | null = null;
  if (v.file) {
    const ext = (v.file.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
    path = `${v.orgId}/${v.projectId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, v.file, { contentType: v.file.type || undefined });
    if (error) throw new Error(`The invoice file could not be uploaded: ${error.message}`);
  }
  const { error } = await supabase.from('actual_cost_entries').insert({
    organization_id: v.orgId,
    project_id: v.projectId,
    entered_by: v.userId,
    entry_date: v.entryDate,
    cost_type: 'lump_sum',
    description: v.description.trim(),
    lump_amount: v.amount,
    total_amount: v.amount,
    cost_category: 'equipment',
    equipment_vendor: v.vendor.trim(),
    equipment_invoice_number: v.invoiceNumber.trim() || null,
    rental_start: v.rentalStart || null,
    rental_end: v.rentalEnd || null,
    equipment_document_path: path,
    equipment_document_name: v.file?.name ?? null,
    // Crew companies keep one spending ledger: the same row is their Crew Tracker equipment expense.
    ...(v.isCrew ? { tracker_category: CREW_EQUIPMENT_CATEGORY } : {}),
  });
  if (error) {
    if (path) await supabase.storage.from(BUCKET).remove([path]);
    throw error;
  }
}

/** Where an entry's attached invoice or receipt lives, if it has one. */
export function equipmentDocument(entry: EquipmentCost): { bucket: string; path: string } | null {
  if (entry.equipment_document_path) return { bucket: BUCKET, path: entry.equipment_document_path };
  if (entry.tracker_receipt_path) return { bucket: 'crew-receipts', path: entry.tracker_receipt_path };
  return null;
}

/**
 * Equipment costs a company logged against one project. Private to that
 * company: the rows live in its own cost ledger and no other company can read them.
 */
export function useEquipmentCosts(projectId: string) {
  const { user, userOrgRoles } = useAuth();
  const client = useQueryClient();
  const orgs = userOrgRoles.map(r => r.organization).filter((o): o is NonNullable<typeof o> => !!o?.id);
  const orgIds = orgs.map(o => o.id);

  const access = useQuery({
    queryKey: ['equipment-cost-access', projectId, user?.id, orgIds.join(',')],
    enabled: !!user && !!projectId && orgIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('project_participants').select('organization_id')
        .eq('project_id', projectId).eq('invite_status', 'ACCEPTED').in('organization_id', orgIds);
      if (error) throw error;
      return data?.[0]?.organization_id ?? null;
    },
  });
  const orgId = access.data ?? null;
  const viewerOrgType = orgs.find(o => o.id === orgId)?.type;
  const isCrew = viewerOrgType === 'FC';
  const orgType: 'GC' | 'TC' | 'FC' = viewerOrgType === 'TC' ? 'TC' : isCrew ? 'FC' : 'GC';

  const costs = useQuery({
    queryKey: ['equipment-costs', orgId, projectId],
    enabled: !!orgId,
    queryFn: async () => {
      if (!orgId) return [];
      const { data, error } = await supabase.from('actual_cost_entries').select('*')
        .eq('organization_id', orgId).eq('project_id', projectId)
        .or(`cost_category.eq.equipment,tracker_category.eq."${CREW_EQUIPMENT_CATEGORY}"`)
        .order('entry_date', { ascending: false }).order('id');
      if (error) throw error;
      return data;
    },
  });

  const refresh = () => {
    client.invalidateQueries({ queryKey: ['equipment-costs'] });
    client.invalidateQueries({ queryKey: ['crew-spending'] });
    client.invalidateQueries({ queryKey: ['actual-costs'] });
    client.invalidateQueries({ queryKey: ['actual-costs-project-total'] });
  };

  const add = useMutation({
    mutationFn: async (v: NewEquipmentCost) => {
      if (!orgId || !user) throw new Error('Your company is not on this project');
      await saveEquipmentCost({ ...v, orgId, projectId, userId: user.id, isCrew });
    },
    onSuccess: () => { refresh(); toast.success('Equipment cost saved'); },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (entry: EquipmentCost) => {
      if (!orgId) throw new Error('Your company is not on this project');
      const { data, error } = await supabase.from('actual_cost_entries').delete()
        .eq('id', entry.id).eq('organization_id', orgId).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('This cost could not be removed.');
      const doc = equipmentDocument(entry);
      if (doc) await supabase.storage.from(doc.bucket).remove([doc.path]);
    },
    onSuccess: () => { refresh(); toast.success('Equipment cost removed'); },
    onError: (e: Error) => toast.error(e.message),
  });

  const openDocument = async (entry: EquipmentCost) => {
    const doc = equipmentDocument(entry);
    if (!doc) return;
    const { data, error } = await supabase.storage.from(doc.bucket).createSignedUrl(doc.path, 60);
    if (error) { toast.error(error.message); return; }
    if (data) window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  return {
    orgId, projectId, isCrew, orgType,
    entries: costs.data ?? [],
    isLoading: access.isLoading || costs.isLoading,
    isError: access.isError || costs.isError,
    add, remove, openDocument,
  };
}
