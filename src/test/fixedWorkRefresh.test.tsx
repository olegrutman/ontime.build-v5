import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { FixedWorkCard } from '@/components/change-orders/FixedWorkCard';

const { save } = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock('@/lib/fixedWork', async importOriginal => ({ ...(await importOriginal<any>()), saveFixedWorkStatus: save }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

function mount(onSaved = vi.fn(), onCompleted = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const co = { id: 'order', status: 'approved' };
  client.setQueryData(['co-detail', 'order', 'co'], co);
  render(<QueryClientProvider client={client}><FixedWorkCard co={co} canUpdate pricingReady completedItems={0} itemCount={2} performerName="Our company" onSaved={onSaved} onCompleted={onCompleted} /></QueryClientProvider>);
  return client;
}

describe('work status immediate feedback', () => {
  it('previews a pending save without publishing it and restores status on failure', async () => {
    let reject: (error: Error) => void;
    save.mockImplementationOnce(() => new Promise((_, no) => { reject = no; }));
    const client = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Mark order in progress' }));
    expect(screen.getByRole('status')).toHaveTextContent('Saving…');
    expect(screen.getByRole('button', { name: 'Still in progress' })).toBeDisabled();
    expect(client.getQueryData(['co-detail', 'order', 'co'])).toEqual({ id: 'order', status: 'approved' });
    await act(async () => reject(new Error('Save refused')));
    expect(screen.getByRole('button', { name: 'Mark order in progress' })).toBeEnabled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('publishes completion before alert delivery and keeps approval unchanged', async () => {
    save.mockResolvedValueOnce(undefined);
    const completed = vi.fn(() => new Promise<void>(() => {}));
    const client = mount(vi.fn(), completed);
    fireEvent.click(screen.getByRole('button', { name: 'Mark entire order completed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm entire order' }));
    await waitFor(() => expect(completed).toHaveBeenCalled());
    expect(client.getQueryData<any>(['co-detail', 'order', 'co']).completed_at).toBeTruthy();
    expect(client.getQueryData<any>(['co-detail', 'order', 'co']).status).toBe('approved');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});