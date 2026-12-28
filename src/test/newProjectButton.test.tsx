import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MyProjectsHero } from '@/components/dashboard/projects/MyProjectsHero';

vi.mock('@/lib/router-compat', () => ({ useNavigate: () => vi.fn() }));

const projects = [
  { id: 'p1', name: 'Strohm Residence', status: 'active', contractValue: 250000 },
];

function renderHero(overrides: Record<string, unknown> = {}) {
  return render(
    <MyProjectsHero
      projects={projects}
      projectFinancials={[]}
      recentDocs={[]}
      attentionItems={[]}
      orgType="TC"
      {...overrides}
    />,
  );
}

afterEach(() => cleanup());

describe('one New Project control on the dashboard', () => {
  it('places a project with a review owed before a project waiting on another company', () => {
    renderHero({
      projects: [
        { id: 'waiting', name: 'Waiting job', status: 'active', contractValue: 100 },
        { id: 'review', name: 'Review job', status: 'active', contractValue: 100 },
      ],
      recentDocs: ['waiting', 'review'].map(projectId => ({
        id: projectId, projectId, projectName: projectId, type: 'change_order', title: projectId,
        status: 'submitted', amount: 100, created_at: '2026-12-12', viewerOrgId: 'imis',
        orderOrgId: projectId === 'waiting' ? 'imis' : 'pacifico',
        assignedOrgId: projectId === 'waiting' ? 'haley' : 'imis',
      })),
    });
    const review = screen.getByText('Review job');
    const waiting = screen.getByText('Waiting job');
    expect(review.compareDocumentPosition(waiting) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('shows exactly one New Project button next to the project cards', () => {
    renderHero();
    const buttons = screen.getAllByRole('button', { name: /new project/i });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAttribute('data-sasha-target', 'create-project');
  });

  it('hides the control for roles that cannot start a project', () => {
    renderHero({ canCreate: false });
    expect(screen.queryByRole('button', { name: /new project/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /create project/i })).toBeNull();
  });

  it('keeps a single create control when there are no projects yet', () => {
    render(
      <MyProjectsHero
        projects={[]}
        projectFinancials={[]}
        recentDocs={[]}
        attentionItems={[]}
        orgType="TC"
      />,
    );
    expect(screen.getAllByRole('button', { name: /create project/i })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /new project/i })).toBeNull();
  });

  it('does not add a second New Project button to the top bar on the GC and TC overview', () => {
    const source = readFileSync('src/pages/Dashboard.tsx', 'utf8');
    for (const role of ['GC', 'TC']) {
      const start = source.indexOf(`if (orgType === '${role}') {`);
      const end = source.indexOf('if (orgType ===', start + 10);
      const branch = source.slice(start, end === -1 ? undefined : end);
      expect(start).not.toBe(-1);
      expect(branch.length).toBeGreaterThan(0);
      expect(branch).not.toContain('showNewButton');
    }
  });
});
