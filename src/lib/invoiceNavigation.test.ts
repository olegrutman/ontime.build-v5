import { describe, expect, it } from 'vitest';
import { invoiceDetailHref } from './invoiceNavigation';
import { resolveProjectNextAction } from '@/components/dashboard/projects/projectNextAction';

describe('direct invoice navigation', () => {
  it('targets the specific invoice inside its project', () => {
    expect(invoiceDetailHref('project-1', 'invoice-2')).toBe('/project/project-1/invoices?invoice=invoice-2');
  });
  it('encodes identifiers rather than allowing query injection', () => {
    expect(invoiceDetailHref('p/1', 'i&action=create')).toBe('/project/p%2F1/invoices?invoice=i%26action%3Dcreate');
  });
  it('opens the invoice selected by the project attention action', () => {
    const result = resolveProjectNextAction('project-1', [], [{ id: 'invoice-2', type: 'invoice', title: 'INV-2', projectId: 'project-1', projectName: 'Job' }]);
    expect(result.href).toBe('/project/project-1/invoices?invoice=invoice-2');
  });
  it('opens the submitted invoice rather than the invoice list', () => {
    const result = resolveProjectNextAction('project-1', [{ id: 'invoice-3', type: 'invoice', title: 'INV-3', status: 'SUBMITTED', projectId: 'project-1', projectName: 'Job', amount: 125, created_at: '2026-12-02' }], []);
    expect(result.href).toBe('/project/project-1/invoices?invoice=invoice-3');
  });
});
