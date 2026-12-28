import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/integrations/supabase/types';
import { generateCONumberWith } from '@/lib/coNumber';
import type { COCreatedByRole } from '@/types/changeOrder';
import { buildLineRowsFromItem } from '@/components/change-orders/picker-v3/buildLineRows';
import { itemScenarioNames } from '@/components/change-orders/picker-v3/types';
import type { PickerItem, PickerState } from '@/components/change-orders/picker-v3/types';

export interface SavePickerOrderArgs {
  projectId: string;
  addToCoId?: string | undefined;
  state: PickerState;
  detectedRole: COCreatedByRole;
  orgId: string;
  assignedToOrgId: string | null;
  isTM: boolean;
}

function linePayload(item: PickerItem, firstSort: number, itemIndex: number) {
  return buildLineRowsFromItem(item, firstSort, itemIndex).map(row => ({
    item_name: row.item_name,
    description: row.description,
    unit: row.unit,
    sort_order: row.sort_order,
    location_tag: row.location_tag,
    reason: row.reason,
    task_phase: row.task_phase,
    group_key: row.group_key,
  }));
}

/** Shared by the website's builder and the phone's. Saves the order, every scope line, Crew invitation and add-item activity in one database transaction. */
export async function savePickerOrderWith(client: SupabaseClient<Database>, {
  projectId,
  addToCoId,
  state,
  detectedRole,
  orgId,
  assignedToOrgId,
  isTM,
}: SavePickerOrderArgs): Promise<string[]> {
  let orders: Json[];

  if (addToCoId) {
    orders = state.items.map((item, index) => {
      const lines = linePayload(item, 1, index);
      return {
        lines,
        materials_needed: item.materialsNeeded,
        equipment_needed: item.equipmentNeeded,
        materials_responsible: item.materialResponsible,
        equipment_responsible: item.equipmentResponsible,
      };
    });
  } else {
    orders = [];
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      const docType = item!.docType === 'WO' || isTM ? 'WO' : 'CO';
      const coNumber = await generateCONumberWith(client, {
        projectId,
        creatorOrgId: orgId,
        assignedToOrgId,
        isTM: docType === 'WO',
      });
      orders.push({
        co_number: coNumber,
        // A chosen job-site situation names the order; otherwise the earlier naming applies.
        title: itemScenarioNames(item!)[0]?.substring(0, 120) ?? (item!.narrative
          ? item!.narrative.substring(0, 120)
          : `${item!.systemName ?? ''} · ${item!.causeName ?? ''}`.trim() || coNumber),
        pricing_type: item!.pricingType,
        document_type: docType,
        reason: item!.reason ?? 'owner_request',
        reason_note: [item!.causeName, ...itemScenarioNames(item!)].filter(Boolean).join(' · ') || null,
        location_tag: item!.locations.length > 0 ? item!.locations.join(' + ') : null,
        assigned_to_org_id: assignedToOrgId,
        materials_needed: item!.materialsNeeded,
        equipment_needed: item!.equipmentNeeded,
        materials_responsible: item!.materialResponsible,
        equipment_responsible: item!.equipmentResponsible,
        blocked_by_rfi_id: state.linkedRfiId,
        collaboration_fc_org_id: state.collaboration.requestFcInput ? state.collaboration.assignedFcOrgId : null,
        lines: linePayload(item!, 1, index),
      });
    }
  }

  const { data, error } = await client.rpc('save_picker_order', {
    _project_id: projectId,
    _existing_co_id: (addToCoId ?? null)!,
    _orders: orders,
  });
  if (error) throw error;
  const ids = (data as { co_ids?: string[] | undefined } | null)?.co_ids ?? [];
  if (ids.length === 0) throw new Error('The order was not saved. Please try again.');
  return ids;
}
