import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMaterialsPanel } from '@/components/change-orders/COMaterialsPanel';

// One chainable stub for every read the panel performs. The supplier lookup
// must resolve to a real id, otherwise the Catalog button that opens the
// material picker pop-up never renders.
function chain(table: string): any {
  const target: any = {
    select: () => target,
    eq: () => target,
    neq: () => target,
    in: () => target,
    is: () => target,
    or: () => target,
    gte: () => target,
    lte: () => target,
    order: () => target,
    limit: () => target,
    range: () => target,
    update: () => target,
    insert: () => target,
    delete: () => target,
    maybeSingle: () => Promise.resolve({ data: table === 'suppliers' ? { id: 'sup-1' } : null, error: null }),
    single: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (v: unknown) => void) =>
      Promise.resolve({
        data: table === 'project_participants' ? [{ organization_id: 'org-supplier' }] : [],
        error: null,
        count: 0,
      }).then(resolve),
  };
  return target;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => chain(table), rpc: () => Promise.resolve({ data: null, error: null }) },
}));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, session: null, profile: null, loading: false }),
}));
vi.mock('@/lib/router-compat', async () => {
  const actual = await vi.importActual<typeof import('@/lib/router-compat')>('@/lib/router-compat');
  return { ...actual, useNavigate: () => vi.fn() };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

describe('material picker pop-up exit', () => {
  afterEach(() => vi.clearAllMocks());

  it('opens the material picker with a labeled way back to the order', async () => {
    render(
      <COMaterialsPanel
        coId="co-1"
        orgId="org-1"
        projectId="project-1"
        coTitle="WO-1"
        materials={[]}
        isTC
        isGC={false}
        isFC={false}
        materialsOnSite={false}
        materialsResponsible="TC"
        canEdit
        onRefresh={() => {}}
      />,
    );

    const catalog = await screen.findByRole('button', { name: 'Catalog' });
    fireEvent.click(catalog);

    const back = await screen.findByRole('button', { name: 'Back to order' });
    expect(back).toBeVisible();
    fireEvent.click(back);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Back to order' })).not.toBeInTheDocument());
  });
});
