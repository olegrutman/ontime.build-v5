export type COStatus =
  | 'draft'
  | 'shared'
  | 'work_in_progress'
  | 'closed_for_pricing'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'contracted'
  | 'withdrawn';

export type COPricingType = 'fixed' | 'tm' | 'nte';

export type COCreatedByRole = 'GC' | 'TC' | 'FC';

export type COLaborRole = 'FC' | 'TC';

export type COPricingMode = 'hourly' | 'lump_sum';

export type COLaborPricingMethod = 'crew' | 'manual';

export type COReasonCode =
  | 'addition'
  | 'rework'
  | 'design_change'
  | 'owner_request'
  | 'gc_request'
  | 'damaged_by_others'
  | 'other';

export const CO_REASON_LABELS: Record<COReasonCode, string> = {
  addition:          'Addition',
  rework:            'Rework',
  design_change:     'Design change',
  owner_request:     'Owner request',
  gc_request:        'Contractor request',
  damaged_by_others: 'Damaged by others',
  other:             'Other',
};

export const CO_REASON_COLORS: Record<COReasonCode, { bg: string; text: string }> = {
  addition:          { bg: '#EFF6FF', text: '#1D4ED8' },
  rework:            { bg: '#FFFBEB', text: '#B45309' },
  design_change:     { bg: '#F5F3FF', text: '#6D28D9' },
  owner_request:     { bg: '#F0FDF4', text: '#15803D' },
  gc_request:        { bg: '#F0FDF4', text: '#15803D' },
  damaged_by_others: { bg: '#FEF2F2', text: '#B91C1C' },
  other:             { bg: '#F9FAFB', text: '#6B7280' },
};

export const CO_STATUS_LABELS: Record<COStatus, string> = {
  draft:              'Draft',
  shared:             'Shared',
  work_in_progress:   'Work in Progress',
  closed_for_pricing: 'Closed for Pricing',
  submitted:          'Submitted',
  approved:           'Approved',
  rejected:           'Rejected',
  contracted:         'Contracted',
  withdrawn:          'Withdrawn',
};

export type CODocumentType = 'CO' | 'WO';

export interface ChangeOrder {
  id: string;
  org_id: string;
  project_id: string;
  blocked_by_rfi_id?: string | null | undefined;
  created_by_user_id: string;
  created_by_role: COCreatedByRole;
  co_number: string | null;
  title: string | null;
  status: COStatus;
  pricing_type: COPricingType;
  nte_cap: number | null;
  nte_increase_requested: number | null;
  nte_increase_approved: boolean | null;
  reason: COReasonCode | null;
  reason_note: string | null;
  location_tag: string | null;
  assigned_to_org_id: string | null;
  fc_input_needed: boolean;
  materials_needed: boolean;
  materials_on_site: boolean;
  equipment_needed: boolean;
  materials_responsible: 'GC' | 'TC' | null;
  equipment_responsible: 'GC' | 'TC' | null;
  shared_at: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_note: string | null;
  contracted_at: string | null;
  draft_shared_with_next: boolean;
  /* New CO flow fields */
  use_fc_pricing_base: boolean;
  closed_for_pricing_at: string | null;
  completed_at: string | null;
  completion_acknowledged_at: string | null;
  tc_snapshot_hourly_rate: number | null;
  tc_snapshot_markup_percent: number | null;
  tc_submitted_price: number | null;
  /** Final value after scope-item review; null on legacy whole-order approvals. */
  approved_amount?: number | null | undefined;
  fc_pricing_submitted_at: string | null;
  document_type: CODocumentType;
  withdrawn_at: string | null;
  withdrawn_reason: string | null;
  /** Subcontractor accepted the crew's work; sending upstream is a separate step. */
  crew_approved_at?: string | null | undefined;
  crew_approved_by_user_id?: string | null | undefined;
  /** Crew-approved work the subcontractor keeps as its own cost (not billed upstream). Reversible. */
  kept_internal?: boolean | undefined;
  /** Optional schedule for the work itself; never affects pricing or approval. */
  work_start_date?: string | null | undefined;
  estimated_finish_date?: string | null | undefined;
  /** Fixed-price work progress, reported by the companies on the order; separate from price approval. */
  work_started_at?: string | null | undefined;
  work_completed_on?: string | null | undefined;
  work_progress_checked_at?: string | null | undefined;
  created_at: string;
  updated_at: string;
}

export interface COLineItem {
  id: string;
  co_id: string;
  org_id: string;
  created_by_role: COCreatedByRole;
  catalog_item_id: string | null;
  item_name: string;
  division: string | null;
  category_name: string | null;
  unit: string;
  qty: number | null;
  sort_order: number;
  location_tag: string | null;
  reason: COReasonCode | null;
  description: string | null;
  pricing_type: COPricingType | null;
  /** NULL inherits the order's existing crew/manual default. */
  labor_pricing_method?: COLaborPricingMethod | null | undefined;
  nte_cap: number | null;
  approval_status: 'pending' | 'approved' | 'rejected';
  approval_rejection_reason: string | null;
  approval_decided_by: string | null;
  approval_decided_at: string | null;
  completed_at?: string | null | undefined;
  completed_by_user_id?: string | null | undefined;
  created_at: string;
}

export interface COLaborEntry {
  id: string;
  co_id: string;
  co_line_item_id: string;
  org_id: string;
  entered_by_role: COLaborRole;
  entry_date: string;
  pricing_mode: COPricingMode;
  hours: number | null;
  hourly_rate: number | null;
  lump_sum: number | null;
  base_hourly_rate?: number | null | undefined;
  base_lump_sum?: number | null | undefined;
  markup_percent?: number | null | undefined;
  line_total: number;
  description: string | null;
  is_actual_cost: boolean;
  source_fc_entry_ids?: string[] | null | undefined;
  actual_cost_note: string | null;
  created_at: string;
  /** Crew workload breakdown: crew size × days × hours/day = hours */
  crew_size: number | null;
  days: number | null;
  hours_per_day: number | null;
  /** True when this row mirrors approved crew time rather than an independent manual price. */
  crew_pricing_derived?: boolean | undefined;
  /** NULL means a historical entry that predates crew review. */
  crew_review_status?: 'pending' | 'approved' | 'rejected' | null | undefined;
  crew_reviewed_by_user_id?: string | null | undefined;
  crew_reviewed_at?: string | null | undefined;
  crew_rejection_note?: string | null | undefined;
}

export interface COMaterialItem {
  id: string;
  co_id: string;
  org_id: string;
  added_by_role: string;
  line_number: number;
  description: string;
  supplier_sku: string | null;
  quantity: number;
  uom: string;
  unit_cost: number | null;
  line_cost: number;
  markup_percent: number;
  markup_amount: number;
  billed_amount: number;
  notes: string | null;
  is_on_site: boolean;
  created_at: string;
}

export interface COEquipmentItem {
  id: string;
  co_id: string;
  org_id: string;
  added_by_role: string;
  description: string;
  duration_note: string | null;
  cost: number;
  markup_percent: number;
  markup_amount: number;
  billed_amount: number;
  notes: string | null;
  created_at: string;
}

export interface CONTELogEntry {
  id: string;
  co_id: string;
  requested_by_user_id: string;
  requested_increase: number;
  running_total_at_request: number;
  current_cap_at_request: number;
  approved_by_user_id: string | null;
  approved_at: string | null;
  new_cap_after_approval: number | null;
  rejected_at: string | null;
  rejection_note: string | null;
  created_at: string;
}

export interface COActivityEntry {
  id: string;
  co_id: string;
  project_id: string;
  actor_user_id: string;
  actor_role: string;
  action: string;
  detail: string | null;
  amount: number | null;
  created_at: string;
}

export interface COFinancials {
  laborTotal: number;
  fcLaborTotal: number;
  fcTotalHours: number;
  fcLumpSumTotal: number;
  /** Approved crew charges available for new crew-derived pricing. */
  approvedFcLaborTotal: number;
  approvedFcTotalHours: number;
  approvedFcLumpSumTotal: number;
  tcLaborTotal: number;
  materialsTotal: number;
  materialsCost: number;
  materialsMarkup: number;
  equipmentTotal: number;
  equipmentCost: number;
  equipmentMarkup: number;
  grandTotal: number;
  /** Responsibility-aware billable subtotal (TC labor + TC-procured M&E only). Use this for any "what GC will be billed" headline. */
  billableGrandTotal: number;
  billableGrandTotalWithTax: number;
  billableMaterialsTotal: number;
  billableEquipmentTotal: number;
  billableMaterialsTax: number;
  billableEquipmentTax: number;
  billableTotalTax: number;
  materialResponsible: 'GC' | 'TC';
  equipmentResponsible: 'GC' | 'TC';
  actualCostTotal: number;
  tcActualCostTotal: number;
  /** Own actual costs plus unimported crew billables; each source obligation counts once. */
  tcLaborCostTotal: number;
  fcActualCostTotal: number;
  /**
   * True when the subcontractor priced from the crew's submitted time. In that
   * mode the crew's billable rows and the TC's "internal cost (crew time)" rows
   * mirror the same work — cost cards must count that labor once:
   * use tcActualCostTotal when present, else fcLaborTotal.
   */
  useFcPricingBase: boolean;
  tcBillableToGC: number;
  profitMargin: number | null;
  /** Billable labor, materials and equipment consumed against the authorized NTE ceiling. */
  nteUsedAmount: number;
  nteUsedPercent: number | null;
  materialsTax: number;
  laborTax: number;
  equipmentTax: number;
  totalTax: number;
  grandTotalWithTax: number;
  taxRate: number;
  laborTaxable: boolean;
  taxJurisdictionLabel: string | null;
  retainagePercent: number;
  retainageAmount: number;
  netPayableAmount: number;
  retainageReleased: boolean;
  /**
   * Viewer-scoped totals. Prevents cross-org leakage:
   * - TC owner of CO → ownLaborToUpstream === tcBillableToGC; mats/eq scoped to TC org
   * - FC collaborator → ownLaborToUpstream === sum of FC org's billable labor; mats/eq scoped to FC org
   * - GC viewer → mirrors the global grandTotal
   */
  viewer: {
    ownLaborToUpstream: number;
    ownMaterialsTotal: number;
    ownEquipmentTotal: number;
    ownMaterialsCost: number;
    ownEquipmentCost: number;
    totalToUpstream: number;
    totalToUpstreamWithTax: number;
    /** Retainage / net payable computed off the viewer's own billable amount. */
    retainageAmount: number;
    netPayableAmount: number;
  };
}

export interface ScopeCatalogItem {
  id: string;
  division: string;
  category_id: string;
  category_name: string;
  group_id: string;
  group_label: string;
  item_name: string;
  unit: string;
  category_color: string;
  category_bg: string;
  category_icon: string;
  sort_order: number;
  org_id: string | null;
  /** Phase 4 — optional AI provenance, populated when item is suggested via QA */
  qty?: number | null | undefined;
  quantity_source?: 'ai' | 'manual' | 'photo' | null | undefined;
  ai_confidence?: number | null | undefined;
  ai_reasoning?: string | null | undefined;
}

/** @deprecated Use ScopeCatalogItem instead */
export type WorkOrderCatalogItem = ScopeCatalogItem;

export type COWorkType =
  | 'framing'
  | 'structural'
  | 'wrb'
  | 'demo'
  | 'sheathing'
  | 'blocking'
  | 'exterior'
  | 'backout'
  | 'stairs'
  | 'other';

export interface NewCOLineItem {
  co_id: string;
  org_id: string;
  created_by_role: COCreatedByRole;
  catalog_item_id?: string | undefined;
  item_name: string;
  division?: string | undefined;
  category_name?: string | undefined;
  unit: string;
  qty?: number | undefined;
  sort_order?: number | undefined;
}

export interface NewCOLaborEntry {
  co_id: string;
  co_line_item_id: string;
  org_id: string;
  entered_by_role: COLaborRole;
  entry_date: string;
  pricing_mode: COPricingMode;
  hours?: number | undefined;
  hourly_rate?: number | undefined;
  lump_sum?: number | undefined;
  description?: string | undefined;
  is_actual_cost?: boolean | undefined;
  actual_cost_note?: string | undefined;
  crew_size?: number | null | undefined;
  days?: number | null | undefined;
  hours_per_day?: number | null | undefined;
}

export interface NewCOMaterialItem {
  co_id: string;
  org_id: string;
  added_by_role: string;
  line_number: number;
  description: string;
  supplier_sku?: string | undefined;
  quantity: number;
  uom: string;
  unit_cost?: number | undefined;
  markup_percent?: number | undefined;
  notes?: string | undefined;
  is_on_site?: boolean | undefined;
}

export interface NewCOEquipmentItem {
  co_id: string;
  org_id: string;
  added_by_role: string;
  description: string;
  duration_note?: string | undefined;
  cost: number;
  markup_percent?: number | undefined;
  notes?: string | undefined;
}

export type COCollaboratorType = 'FC';

export type COCollaboratorStatus = 'invited' | 'active' | 'completed' | 'rejected' | 'removed';

export interface COCollaborator {
  id: string;
  co_id: string;
  organization_id: string;
  collaborator_type: COCollaboratorType;
  status: COCollaboratorStatus;
  invited_by_user_id: string;
  completed_by_user_id: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  organization?: {
    id: string;
    name: string;
    type: string;
  } | null | undefined;
}

export interface COFCOrgOption {
  id: string;
  name: string;
  type: 'FC';
}
