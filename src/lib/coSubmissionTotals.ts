import { approvedLaborForReview, finalizedCOApprovalAmount } from '@/lib/coLineReview';
import { summarizeMixedItemLabor } from '@/lib/coItemLaborPricing';
import { crewPricingEntries } from '@/lib/crewHourReview';
import { resolveUpstreamBillerOrgId } from '@/lib/fcPricingBase';
import type { ChangeOrder, COEquipmentItem, COLaborEntry, COLineItem, COMaterialItem } from '@/types/changeOrder';

/**
 * An order's labor, materials and equipment totals from its saved rows.
 *
 * The order screen and the phone's server both price an order from this one
 * calculation, so the amount frozen when an order is sent upstream is the same
 * wherever it is sent from.
 */
export function coOrderTotals({
  co,
  lineItems,
  laborEntries,
  materials,
  equipment,
}: {
  co: ChangeOrder | null | undefined;
  lineItems: COLineItem[];
  laborEntries: COLaborEntry[];
  materials: COMaterialItem[];
  equipment: COEquipmentItem[];
}) {
  const billableLaborEntries = laborEntries.filter(entry => !entry.is_actual_cost);
  const actualCostEntries = laborEntries.filter(entry => entry.is_actual_cost);

  const fcBillableEntries = billableLaborEntries.filter(entry => entry.entered_by_role === 'FC');
  const fcPricingEntries = crewPricingEntries(fcBillableEntries);
  const fcLaborTotal = fcBillableEntries.reduce((sum, entry) => sum + (entry.line_total ?? 0), 0);
  const fcTotalHours = fcBillableEntries
    .filter(entry => entry.pricing_mode === 'hourly')
    .reduce((sum, entry) => sum + (entry.hours ?? 0), 0);
  const fcLumpSumTotal = fcBillableEntries
    .filter(entry => entry.pricing_mode === 'lump_sum')
    .reduce((sum, entry) => sum + (entry.line_total ?? 0), 0);
  const approvedFcLaborTotal = fcPricingEntries.reduce((sum, entry) => sum + (entry.line_total ?? 0), 0);
  const approvedFcTotalHours = fcPricingEntries
    .filter(entry => entry.pricing_mode === 'hourly')
    .reduce((sum, entry) => sum + (entry.hours ?? 0), 0);
  const approvedFcLumpSumTotal = fcPricingEntries
    .filter(entry => entry.pricing_mode === 'lump_sum')
    .reduce((sum, entry) => sum + (entry.line_total ?? 0), 0);
  const tcLaborTotal = billableLaborEntries
    .filter(entry => entry.entered_by_role === 'TC')
    .reduce((sum, entry) => sum + (entry.line_total ?? 0), 0);

  // Each item independently uses crew-derived or manual labor pricing. NULL
  // inherits the existing order default so historical orders keep their totals.
  const mixedLabor = summarizeMixedItemLabor(lineItems, laborEntries, !!co?.use_fc_pricing_base);
  const laborTotal = mixedLabor.laborTotal;
  const materialsCost = materials.reduce((sum, material) => sum + (material.line_cost ?? 0), 0);
  const materialsMarkup = materials.reduce((sum, material) => sum + (material.markup_amount ?? 0), 0);
  const materialsTotal = materials.reduce((sum, material) => sum + (material.billed_amount ?? 0), 0);
  const equipmentCost = equipment.reduce((sum, item) => sum + (item.cost ?? 0), 0);
  const equipmentMarkup = equipment.reduce((sum, item) => sum + (item.markup_amount ?? 0), 0);
  const equipmentTotal = equipment.reduce((sum, item) => sum + (item.billed_amount ?? 0), 0);
  // Toggle OFF → only TC's own labor counts toward GC price; Toggle ON → use the calculated fc-based price
  const tcBillableToGC = mixedLabor.hasCrewItems && co?.tc_submitted_price && co.tc_submitted_price > 0
    ? co.tc_submitted_price
    : tcLaborTotal;
  // Bug 2: grandTotal uses tcBillableToGC to avoid double-counting when FC pricing is base
  const grandTotal = tcBillableToGC + materialsTotal + equipmentTotal;
  const finalizedApprovalAmount = finalizedCOApprovalAmount(co);
  const hasPartialLineApproval = finalizedApprovalAmount != null && lineItems.some(item => item.approval_status === 'rejected');
  const approvedTcBillableToGC = hasPartialLineApproval
    ? approvedLaborForReview(lineItems, laborEntries)
    : tcBillableToGC;

  return {
    billableLaborEntries,
    actualCostEntries,
    fcLaborTotal,
    fcTotalHours,
    fcLumpSumTotal,
    approvedFcLaborTotal,
    approvedFcTotalHours,
    approvedFcLumpSumTotal,
    tcLaborTotal,
    mixedLabor,
    laborTotal,
    materialsCost,
    materialsMarkup,
    materialsTotal,
    equipmentCost,
    equipmentMarkup,
    equipmentTotal,
    tcBillableToGC,
    grandTotal,
    finalizedApprovalAmount,
    hasPartialLineApproval,
    approvedTcBillableToGC,
  };
}

/**
 * What the company billing upstream actually invoices: materials and equipment
 * the General Contractor procures are paid on its own purchase order, so they
 * stay out of the billable price.
 */
export function coBillableTotals({
  co,
  contractMaterialResponsibility,
  materialsTotal,
  equipmentTotal,
  finalizedApprovalAmount,
  approvedTcBillableToGC,
}: {
  co: ChangeOrder | null | undefined;
  /** The project agreement's material responsibility, when the order sets none. */
  contractMaterialResponsibility: 'GC' | 'TC' | null | undefined;
  materialsTotal: number;
  equipmentTotal: number;
  finalizedApprovalAmount: number | null | undefined;
  approvedTcBillableToGC: number;
}) {
  const matResp: 'GC' | 'TC' = ((co as any)?.co_material_responsible_override
    ?? (co as any)?.materials_responsible
    ?? contractMaterialResponsibility
    ?? 'TC') as 'GC' | 'TC';
  const eqResp: 'GC' | 'TC' = ((co as any)?.co_equipment_responsible_override
    ?? (co as any)?.equipment_responsible
    ?? 'TC') as 'GC' | 'TC';
  const billableMaterialsTotal = matResp === 'TC' ? materialsTotal : 0;
  const billableEquipmentTotal = eqResp === 'TC' ? equipmentTotal : 0;
  const billableGrandTotal = finalizedApprovalAmount ?? (approvedTcBillableToGC + billableMaterialsTotal + billableEquipmentTotal);
  return { matResp, eqResp, billableMaterialsTotal, billableEquipmentTotal, billableGrandTotal };
}

/** The project agreement's material responsibility: the trade agreement's answer first. */
export function contractMaterialResponsibility(
  rows: readonly { from_role: string | null; material_responsibility: string | null }[],
): 'GC' | 'TC' {
  const trade = rows.find(r => (r.from_role ?? '') !== 'Owner');
  return ((trade ?? rows[0])?.material_responsibility as 'GC' | 'TC') ?? 'TC';
}

/**
 * One company's own share of an order: what it sends upstream and what it costs it. The owning
 * company sees everything it procured; a collaborator only its own rows; and materials or
 * equipment the General Contractor procures never count for a Subcontractor.
 */
export function coViewerTotals({
  co, orgId, lineItems, billableLaborEntries, materials, equipment,
  hasPartialLineApproval, approvedTcBillableToGC,
  materialsTotal, equipmentTotal, materialsCost, equipmentCost, matResp, eqResp,
}: {
  co: ChangeOrder | null | undefined;
  orgId: string | null | undefined;
  lineItems: COLineItem[];
  billableLaborEntries: COLaborEntry[];
  materials: COMaterialItem[];
  equipment: COEquipmentItem[];
  hasPartialLineApproval: boolean;
  approvedTcBillableToGC: number;
  materialsTotal: number;
  equipmentTotal: number;
  materialsCost: number;
  equipmentCost: number;
  matResp: 'GC' | 'TC';
  eqResp: 'GC' | 'TC';
}) {
  const ownerIsViewer = !!orgId && co?.org_id === orgId;
  // The upstream biller is normally the owning org, but when a crew creates the
  // work order and routes it to their subcontractor, that subcontractor is the
  // one billing upstream — so they get the toggle-derived billable price, while
  // the creating crew bills only its own labor down-line.
  const upstreamBillerOrgId = resolveUpstreamBillerOrgId(co as any);
  const isUpstreamBiller = !!orgId && orgId === upstreamBillerOrgId;
  const viewerLaborTotal = orgId
    ? billableLaborEntries.filter(e => e.org_id === orgId).reduce((s, e) => s + (e.line_total ?? 0), 0)
    : 0;
  const approvedViewerLaborTotal = hasPartialLineApproval
    ? billableLaborEntries
      .filter(entry => entry.org_id === orgId && lineItems.some(item => item.id === entry.co_line_item_id && item.approval_status === 'approved'))
      .reduce((sum, entry) => sum + (entry.line_total ?? 0), 0)
    : viewerLaborTotal;
  const viewerOwnLaborToUpstream = isUpstreamBiller ? approvedTcBillableToGC : approvedViewerLaborTotal;
  const viewerMaterialsTotal = orgId ? materials.filter(m => m.org_id === orgId).reduce((s, m) => s + (m.billed_amount ?? 0), 0) : 0;
  const viewerMaterialsCost  = orgId ? materials.filter(m => m.org_id === orgId).reduce((s, m) => s + (m.line_cost ?? 0), 0) : 0;
  const viewerEquipmentTotal = orgId ? equipment.filter(e => e.org_id === orgId).reduce((s, e) => s + (e.billed_amount ?? 0), 0) : 0;
  const viewerEquipmentCost  = orgId ? equipment.filter(e => e.org_id === orgId).reduce((s, e) => s + (e.cost ?? 0), 0) : 0;
  // Responsibility gate: when the GC procures materials/equipment, the supplier bills
  // the GC directly. A TC viewer must NOT see those dollars (not their cost, not their
  // revenue) even when they own the CO — fall back to rows their own org entered.
  const canRollUpMaterials = (ownerIsViewer || isUpstreamBiller) && matResp === 'TC';
  const canRollUpEquipment = (ownerIsViewer || isUpstreamBiller) && eqResp === 'TC';

  const scopedMaterialsTotal = canRollUpMaterials ? materialsTotal : viewerMaterialsTotal;
  const scopedEquipmentTotal = canRollUpEquipment ? equipmentTotal : viewerEquipmentTotal;
  const scopedMaterialsCost  = canRollUpMaterials ? materialsCost  : viewerMaterialsCost;
  const scopedEquipmentCost  = canRollUpEquipment ? equipmentCost  : viewerEquipmentCost;
  const viewerTotalToUpstream = viewerOwnLaborToUpstream + scopedMaterialsTotal + scopedEquipmentTotal;
  return {
    upstreamBillerOrgId, isUpstreamBiller, viewerOwnLaborToUpstream,
    scopedMaterialsTotal, scopedEquipmentTotal, scopedMaterialsCost, scopedEquipmentCost, viewerTotalToUpstream,
  };
}
