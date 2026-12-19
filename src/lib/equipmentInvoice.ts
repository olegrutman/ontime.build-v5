export const MAX_EQUIPMENT_INVOICE_BYTES = 20 * 1024 * 1024;

export interface EquipmentProjectOption {
  id: string;
  name: string;
  location: string;
}

export function equipmentUploadOrgType(type: string | null): 'GC' | 'TC' | 'FC' | null {
  return type === 'GC' || type === 'TC' || type === 'FC' ? type : null;
}

export interface EquipmentInvoiceRead {
  vendor: string;
  description: string;
  invoiceNumber: string;
  invoiceDate: string;
  rentalStart: string;
  rentalEnd: string;
  amount: number;
  projectId: string;
  projectConfidence: number;
  matchReason: string;
  warnings: string[];
  projects: EquipmentProjectOption[];
}

/** PDF rules shared by the drop zone and its tests. The server also checks the file signature. */
export function equipmentInvoiceFileError(file: { name: string; type: string; size: number }): string | null {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) return 'Choose a PDF invoice. Photos can still be attached using manual entry.';
  if (file.size <= 0) return 'This PDF is empty. Choose a different file.';
  if (file.size > MAX_EQUIPMENT_INVOICE_BYTES) return 'The PDF must be 20 MB or smaller.';
  return null;
}

/** A fixed project always wins; otherwise accept only a suggestion in the returned project list. */
export function initialEquipmentProject(read: EquipmentInvoiceRead, fixedProjectId?: string): string {
  if (fixedProjectId) return fixedProjectId;
  return read.projects.some(p => p.id === read.projectId) ? read.projectId : '';
}
