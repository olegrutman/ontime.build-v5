import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FieldOperationsCard } from '@/components/field-reports/FieldOperationsCard';
import { DashboardFieldOperations } from '@/components/dashboard/DashboardFieldOperations';
import {
  buildFieldOperationsModel,
  type FieldOperationsItem,
  type FieldOperationsModel,
  type FieldOperationsReport,
} from '@/lib/fieldOperations';

const today = '2026-11-19';
const companies = [{ id: 'crew', name: 'Framing Company' }, { id: 'sub', name: 'Subcontractor' }];

// The dashboard card reads the signed-in company and the portfolio hook; the
// collapse behaviour is what this file checks, so both are stubbed here.
const portfolio = vi.hoisted(() => ({ rows: [] as any[] }));
vi.mock('@/lib/router-compat', () => ({
  useNavigate: () => vi.fn(),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock('@/components/field-reports/RequestFieldReportButton', () => ({
  RequestFieldReportButton: ({ projectId }: { projectId: string }) => <button type="button">Request Field Report: {projectId}</button>,
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ in: () => ({ order: () => ({ range: () => Promise.resolve({ data: [], error: null }) }) }) }) }) },
}));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, userOrgRoles: [{ organization_id: 'sub', organization: { id: 'sub' } }] }),
}));
vi.mock('@/hooks/useFieldOperationsPortfolio', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/useFieldOperationsPortfolio')>();
  return {
    ...actual,
    useFieldOperationsPortfolio: () => ({ rows: portfolio.rows, isLoading: false, isError: false, refetch: vi.fn() }),
  };
});

function emptyModel(): FieldOperationsModel {
  return buildFieldOperationsModel({ reports: [], items: [], companies, orgIds: ['sub'], currentOrgId: 'sub', role: 'TC', canAuthor: false, today });
}

function modelFor(projectId: string, options: { blocker?: boolean | undefined; reviewed?: boolean | undefined } = {}): FieldOperationsModel {
  const report: FieldOperationsReport = {
    id: `report-${projectId}`, project_id: projectId, crew_org_id: 'crew', reviewer_org_id: 'sub',
    report_date: today, status: options.reviewed ? 'released' : 'submitted', created_at: '2026-11-19T08:00:00Z', submitted_at: '2026-11-19T09:00:00Z',
  };
  const items: FieldOperationsItem[] = [
    {
      id: `item-${projectId}`, report_id: report.id, project_id: projectId, crew_org_id: 'crew', reviewer_org_id: 'sub',
      kind: 'progress', description: 'Installed the second-floor trusses.', quantity: null, unit: null,
      status: options.reviewed ? 'released' : 'crew_confirmed', created_at: '2026-11-19T09:00:00Z', confirmed_at: '2026-11-19T09:00:00Z',
    },
  ];
  if (options.blocker) {
    items.push({
      id: `blocker-${projectId}`, report_id: report.id, project_id: projectId, crew_org_id: 'crew', reviewer_org_id: 'sub',
      kind: 'blocker', description: 'Wait for the plumber to finish work in the kitchen.', quantity: null, unit: null,
      status: 'crew_confirmed', created_at: '2026-11-19T09:30:00Z', confirmed_at: '2026-11-19T09:30:00Z',
    });
  }
  return buildFieldOperationsModel({
    reports: [report], items, companies,
    orgIds: ['sub'], currentOrgId: 'sub', role: 'TC', canAuthor: true, today,
  });
}

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const card = (model: FieldOperationsModel, projectId: string) => (
  <FieldOperationsCard model={model} isLoading={false} isError={false} onRetry={() => {}} onNavigate={() => {}} projectId={projectId} />
);

describe('Field Operations card open/closed rule', () => {
  it('opens the overview card when a report awaits review', () => {
    render(card(modelFor('project-1'), 'project-1'));
    expect(screen.getByText('Latest field update')).toBeInTheDocument();
    expect(screen.getByText('Awaiting review')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Collapse Field Operations details' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps the overview card closed when today\'s report is already released', () => {
    render(card(modelFor('project-released', { reviewed: true }), 'project-released'));
    expect(screen.queryByText('Latest field update')).toBeNull();
    expect(screen.getByText('Released')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Expand Field Operations details' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps the dashboard card closed when every report is already released', () => {
    const projects = [{ id: 'r', name: 'Bravo released', status: 'active' }];
    portfolio.rows = [{ projectId: 'r', projectName: 'Bravo released', model: modelFor('r', { reviewed: true }) }];
    render(<DashboardFieldOperations projects={projects} role="TC" />);
    expect(screen.getByRole('button', { name: 'Expand Field Operations project list' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('keeps the overview card closed when there is no report, and does not remember a hand-made choice', () => {
    const { unmount } = render(card(emptyModel(), 'project-quiet'));
    expect(screen.queryByText('Latest field update')).toBeNull();
    expect(screen.getByText('No report today')).toBeInTheDocument();
    expect(screen.getByLabelText('Five-day Field Report pulse')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Request Field Report: project-quiet' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Expand Field Operations details' }));
    expect(screen.getByText('Latest field update')).toBeInTheDocument();

    // Coming back later, the card follows the reports again, not the earlier click.
    unmount();
    render(card(emptyModel(), 'project-quiet'));
    expect(screen.queryByText('Latest field update')).toBeNull();
    expect(screen.getByRole('button', { name: 'Expand Field Operations details' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('lists dashboard jobs awaiting review first, then released, then jobs with nothing', () => {
    const projects = [
      { id: 'n', name: 'Alpha nothing', status: 'active' },
      { id: 'r', name: 'Bravo released', status: 'active' },
      { id: 'w', name: 'Charlie waiting', status: 'active' },
    ];
    portfolio.rows = [
      { projectId: 'n', projectName: 'Alpha nothing', model: emptyModel() },
      { projectId: 'r', projectName: 'Bravo released', model: modelFor('r', { reviewed: true }) },
      { projectId: 'w', projectName: 'Charlie waiting', model: modelFor('w') },
    ];

    render(<DashboardFieldOperations projects={projects} role="TC" />);

    expect(screen.getByRole('button', { name: 'Collapse Field Operations project list' })).toHaveAttribute('aria-expanded', 'true');
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((row) => row.getAttribute('data-group'))).toEqual(['awaiting', 'reported', 'none']);
    expect(rows[0]!.textContent).toContain('Charlie waiting');
    expect(rows[1]!.textContent).toContain('Bravo released');
    expect(rows[2]!.textContent).toContain('Alpha nothing');
    expect(screen.getByRole('button', { name: 'Review Charlie waiting' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Bravo released report' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Request Field Report: n' })).toBeInTheDocument();
  });

  it('shows four jobs until "Show all" is chosen', () => {
    const projects = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: `Project ${id}`, status: 'active' }));
    portfolio.rows = projects.map((project) => ({ projectId: project.id, projectName: project.name, model: modelFor(project.id) }));

    render(<DashboardFieldOperations projects={projects} role="TC" />);

    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 5 projects' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
  });

  it('keeps the dashboard card closed when no job has a report, with the counts still visible', () => {
    const projects = ['a', 'b'].map((id) => ({ id, name: `Project ${id}`, status: 'active' }));
    portfolio.rows = projects.map((project) => ({ projectId: project.id, projectName: project.name, model: emptyModel() }));

    render(<DashboardFieldOperations projects={projects} role="TC" />);

    expect(screen.getByRole('button', { name: 'Expand Field Operations project list' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.getByText('missing today')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show Field Operations project list' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });
});
