import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from '@/test/memoryRouterCompat';
import { InvoicesTab } from './InvoicesTab';

const { records, reads } = vi.hoisted(() => ({
  records: { invoices: [{ id: 'invoice-2', project_id: 'project-1', contract_id: 'contract-1', status: 'PAID' }] as Array<Record<string, unknown>> },
  reads: [] as Array<[string, string, unknown]>,
}));
vi.mock('@/lib/router-compat', () => import('@/test/memoryRouterCompat'));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ userOrgRoles: [{ organization: { id: 'org-1', type: 'TC' } }], permissions: {}, loading: false }) }));
vi.mock('@/hooks/useSOVReadiness', () => ({ useSOVReadiness: () => ({ isReady: true, loading: false }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (table: string) => {
  const data = table === 'invoices' ? records.invoices : [{ id: 'contract-1', from_org_id: 'org-1', to_org_id: 'org-2' }];
  const query = {
    select: () => query,
    eq: (column: string, value: unknown) => { reads.push([table, column, value]); return query; },
    order: () => Promise.resolve({ data, error: null }),
    then: (resolve: (result: unknown) => unknown) => Promise.resolve({ data, error: null }).then(resolve),
  };
  return query;
} } }));
vi.mock('./InvoiceDetail', () => ({ InvoiceDetail: ({ invoiceId, onBack }: { invoiceId: string; onBack: () => void }) => <div><output data-testid="invoice-id">{invoiceId}</output><button onClick={onBack}>Return to list</button></div> }));
vi.mock('./InvoiceTableView', () => ({ InvoiceTableView: () => null }));
vi.mock('./CreateInvoiceFromCOs', () => ({ CreateInvoiceFromCOs: () => null }));
vi.mock('./CreateInvoiceFromSOV', () => ({ CreateInvoiceFromSOV: () => null }));

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}{location.search}</output>;
}
function open(url = '/project/project-1/invoices?invoice=invoice-2&keep=1') {
  return render(<MemoryRouter initialEntries={[url]}><Location /><InvoicesTab projectId="project-1" retainagePercent={0} /></MemoryRouter>);
}
afterEach(() => { cleanup(); reads.length = 0; });
describe('invoice URL selection', () => {
  it('opens the requested invoice after its authorized project read', async () => {
    open();
    expect(await screen.findByTestId('invoice-id')).toHaveTextContent('invoice-2');
    expect(reads).toContainEqual(['invoices', 'project_id', 'project-1']);
  });
  it('restores the same invoice when reopened from a saved URL', async () => {
    const first = open();
    await screen.findByTestId('invoice-id');
    first.unmount();
    open();
    expect(await screen.findByTestId('invoice-id')).toHaveTextContent('invoice-2');
  });
  it('returns to the list without discarding unrelated URL parameters', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Return to list' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/project/project-1/invoices?keep=1');
    expect(screen.queryByTestId('invoice-id')).not.toBeInTheDocument();
  });
  it('does not open an invoice absent from the authorized project results', async () => {
    open('/project/project-1/invoices?invoice=other-project-invoice');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByTestId('invoice-id')).not.toBeInTheDocument();
  });
});
