export interface EditableWoInvoiceLine {
  source_co_id: string | null;
  source_entry_ids: string[] | null;
  current_billed: number | null;
  billed_percent: number | null;
  description: string | null;
  source_line_item_id?: string | null | undefined;
}

export interface EditableWoInvoice {
  id: string;
  invoiceNumber: string;
  contractId: string | null;
  retainagePercent: number;
  periodStart?: string | null | undefined;
  periodEnd?: string | null | undefined;
  lines: EditableWoInvoiceLine[];
}
