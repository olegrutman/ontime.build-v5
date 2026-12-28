import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from '@/test/memoryRouterCompat';
import { ProjectReportBreakdown } from '@/components/reporting/ProjectReportBreakdown';
import { KPICard } from '@/components/ui/kpi-card';
import type { ReportProject } from '@/lib/yearlyReporting';

vi.mock('@/lib/router-compat', () => import('@/test/memoryRouterCompat'));

const row: ReportProject = {
  id: 'project-a', name: 'Clutch Barn', original_value: 39500, original_cost: 15000,
  approved_value: 50380, pending_value: 1200, billed: 46088.51, costs: 19060,
  collected: 30000, paid: 10000, equipment: 0, private_cost: 0,
  billed_to_date: 46088.51, unpaid: 16088.51, remaining: 4291.49,
};

describe('Reports presentation', () => {
  it('starts each project collapsed with period results and unbilled work, then reveals details', () => {
    render(<MemoryRouter><ProjectReportBreakdown row={row} cash={false} pending={false} search="basis=billed" /></MemoryRouter>);
    expect(screen.getByText('Unbilled')).toBeVisible();
    expect(screen.getByText('$4,291.49')).toBeVisible();
    expect(screen.getByText('$46,088.51')).toBeVisible();
    expect(screen.queryByRole('table', { name: 'Clutch Barn planned versus actual' })).not.toBeInTheDocument();
    const trigger = screen.getByRole('button', { name: 'View details' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(screen.getByRole('button', { name: 'Hide details' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('table', { name: 'Clutch Barn planned versus actual' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Hide details' }));
    expect(screen.queryByRole('table', { name: 'Clutch Barn planned versus actual' })).not.toBeInTheDocument();
  });

  it('keeps an agreement warning visible while the project details are collapsed', () => {
    const mismatch = { ...row, baseline_kind: 'work_orders' as const, original_value: 50000, work_order_value: 50000, work_order_cost: 20000, work_order_count: 2 };
    render(<MemoryRouter><ProjectReportBreakdown row={mismatch} cash={false} pending={false} search="" /></MemoryRouter>);
    expect(screen.getByRole('alert', { name: 'Agreement total mismatch' })).toBeVisible();
    expect(screen.queryByRole('table', { name: 'Clutch Barn planned versus actual' })).not.toBeInTheDocument();
  });

  it('opens the supplied project numbers inside a KPI breakdown instead of repeating only the headline', () => {
    render(<KPICard label="Remaining to bill" value={4291.49} isText textValue="$4,291.49" subtitle="Known approved value minus billed"><div>8 projects and their unbilled amounts</div></KPICard>);
    fireEvent.click(screen.getByRole('button', { name: 'View Remaining to bill breakdown' }));
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(screen.getByText('8 projects and their unbilled amounts')).toBeVisible();
  });
});
