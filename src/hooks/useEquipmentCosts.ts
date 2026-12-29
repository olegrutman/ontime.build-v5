import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { type EquipmentCost, EQUIPMENT_BUCKET, deleteEquipmentCost, equipmentCompanyOn, equipmentDocument, insertEquipmentCost, loadEquipmentCosts } from '@/lib/equipmentCostData';

export type { EquipmentCost };

const BUCKET = EQUIPMENT_BUCKET;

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
  try {
    await insertEquipmentCost(supabase, { ...v, documentPath: path, documentName: v.file?.name ?? null });
  } catch (error) {
    if (path) await supabase.storage.from(BUCKET).remove([path]);
    throw error;
  }
}

export { equipmentDocument };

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
    queryFn: () => equipmentCompanyOn(supabase, projectId, orgIds),
  });
  const orgId = access.data ?? null;
  const viewerOrgType = orgs.find(o => o.id === orgId)?.type;
  const isCrew = viewerOrgType === 'FC';
  const orgType: 'GC' | 'TC' | 'FC' = viewerOrgType === 'TC' ? 'TC' : isCrew ? 'FC' : 'GC';

  const costs = useQuery({
    queryKey: ['equipment-costs', orgId, projectId],
    enabled: !!orgId,
    queryFn: () => (orgId ? loadEquipmentCosts(supabase, orgId, projectId) : Promise.resolve([])),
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
      await deleteEquipmentCost(supabase, entry, orgId);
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
