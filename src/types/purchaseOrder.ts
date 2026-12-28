export type POStatus = 'DRAFT' | 'SENT' | 'ACTIVE' | 'PENDING_APPROVAL' | 'SUBMITTED' | 'PRICED' | 'ORDERED' | 'READY_FOR_DELIVERY' | 'DELIVERED' | 'FINALIZED';

export interface PurchaseOrder {
  id: string;
  organization_id: string;
  project_id?: string | null | undefined;
  work_item_id?: string | null | undefined;
  material_order_id?: string | null | undefined;
  supplier_id: string;
  po_number: string;
  po_name: string;
  status: POStatus;
  notes?: string | null | undefined;
  sent_at?: string | null | undefined;
  sent_by?: string | null | undefined;
  submitted_at?: string | null | undefined;
  submitted_by?: string | null | undefined;
  priced_at?: string | null | undefined;
  priced_by?: string | null | undefined;
  ordered_at?: string | null | undefined;
  delivered_at?: string | null | undefined;
  ready_for_delivery_at?: string | null | undefined;
  download_token?: string | undefined;
  sales_tax_percent?: number | null | undefined;
  // Estimate/pack origin
  source_estimate_id?: string | null | undefined;
  source_pack_name?: string | null | undefined;
  pack_modified?: boolean | null | undefined;
  created_at: string;
  approved_by?: string | null | undefined;
  approved_at?: string | null | undefined;
  updated_at: string;
  // Pricing visibility
  created_by_org_id?: string | null | undefined;
  pricing_owner_org_id?: string | null | undefined;
  // PO-level totals
  po_subtotal_estimate_items?: number | null | undefined;
  po_subtotal_non_estimate_items?: number | null | undefined;
  po_subtotal_total?: number | null | undefined;
  po_tax_total?: number | null | undefined;
  po_total?: number | null | undefined;
  tax_percent_applied?: number | null | undefined;
  // Relations
  organization?: { name: string; org_code: string } | null | undefined;
  supplier?: { id: string; name: string; supplier_code: string; contact_info?: string | null | undefined; organization_id?: string | undefined } | null | undefined;
  project?: { id: string; name: string } | null | undefined;
  work_item?: { id: string; title: string } | null | undefined;
  line_items?: POLineItem[] | undefined;
}

export interface POLineItem {
  id: string;
  po_id: string;
  line_number: number;
  supplier_sku?: string | null | undefined;
  description: string;
  quantity: number;
  uom: string;
  pieces?: number | null | undefined;
  length_ft?: number | null | undefined;
  computed_bf?: number | null | undefined;
  computed_lf?: number | null | undefined;
  unit_price?: number | null | undefined;
  line_total?: number | null | undefined;
  notes?: string | null | undefined;
  // Supplier pricing
  lead_time_days?: number | null | undefined;
  supplier_notes?: string | null | undefined;
  is_unavailable?: boolean | undefined;
  // Pricing traceability
  source_estimate_item_id?: string | null | undefined;
  source_pack_name?: string | null | undefined;
  price_source?: string | null | undefined;
  original_unit_price?: number | null | undefined;
  price_adjusted_by_supplier?: boolean | undefined;
  adjustment_reason?: string | null | undefined;
  created_at: string;
}

export const PO_STATUS_LABELS: Record<POStatus, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  ACTIVE: 'Active',
  PENDING_APPROVAL: 'Pending Approval',
  SUBMITTED: 'Submitted',
  PRICED: 'Priced',
  ORDERED: 'Ordered',
  READY_FOR_DELIVERY: 'Ready for Delivery',
  DELIVERED: 'Delivered',
  FINALIZED: 'Finalized',
};

export const PO_STATUS_COLORS: Record<POStatus, string> = {
  DRAFT: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300',
  SENT: 'bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300',
  ACTIVE: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300',
  PENDING_APPROVAL: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
  SUBMITTED: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  PRICED: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  ORDERED: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300',
  READY_FOR_DELIVERY: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300',
  DELIVERED: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  FINALIZED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
};
