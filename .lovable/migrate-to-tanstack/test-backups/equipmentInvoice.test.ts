import { describe, expect, it } from 'vitest';
import { equipmentInvoiceFileError, equipmentUploadOrgType, initialEquipmentProject, MAX_EQUIPMENT_INVOICE_BYTES, type EquipmentInvoiceRead } from '@/lib/equipmentInvoice';

const read = (projectId: string): EquipmentInvoiceRead => ({
  vendor: 'Northstar Rentals', description: 'Scissor lift', invoiceNumber: 'INV-1', invoiceDate: '2026-12-18',
  rentalStart: '2026-12-15', rentalEnd: '', amount: 1200, projectId, projectConfidence: 0.9,
  matchReason: 'Project name on invoice', warnings: [],
  projects: [{ id: 'project-1', name: 'Sandbox 2', location: '' }, { id: 'project-2', name: 'Sandbox 3', location: '' }],
});

describe('equipment invoice PDF rules', () => {
  it('accepts a PDF by content type or file extension', () => {
    expect(equipmentInvoiceFileError({ name: 'invoice.pdf', type: 'application/pdf', size: 1000 })).toBeNull();
    expect(equipmentInvoiceFileError({ name: 'invoice.PDF', type: '', size: 1000 })).toBeNull();
  });

  it('rejects non-PDF, empty and oversized uploads', () => {
    expect(equipmentInvoiceFileError({ name: 'invoice.png', type: 'image/png', size: 1000 })).toMatch(/PDF/);
    expect(equipmentInvoiceFileError({ name: 'invoice.pdf', type: 'application/pdf', size: 0 })).toMatch(/empty/);
    expect(equipmentInvoiceFileError({ name: 'invoice.pdf', type: 'application/pdf', size: MAX_EQUIPMENT_INVOICE_BYTES + 1 })).toMatch(/20 MB/);
  });
});

describe('equipment invoice company access', () => {
  it('offers upload to contractors and crews, not suppliers or unknown company types', () => {
    expect(equipmentUploadOrgType('GC')).toBe('GC');
    expect(equipmentUploadOrgType('TC')).toBe('TC');
    expect(equipmentUploadOrgType('FC')).toBe('FC');
    expect(equipmentUploadOrgType('SUPPLIER')).toBeNull();
    expect(equipmentUploadOrgType(null)).toBeNull();
  });
});

describe('equipment invoice project suggestion', () => {
  it('uses the suggested project only when it is an available choice', () => {
    expect(initialEquipmentProject(read('project-2'))).toBe('project-2');
    expect(initialEquipmentProject(read('not-available'))).toBe('');
  });

  it('keeps a project-page upload on that project', () => {
    expect(initialEquipmentProject(read('project-2'), 'project-1')).toBe('project-1');
  });
});
