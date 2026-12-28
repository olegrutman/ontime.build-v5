import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrandLockup } from '@/components/brand/BrandLockup';

// The brand mark must stay visible on every signed-in screen, including inside
// a project, where the dashboard sidebar is replaced by the project sidebar.
const navigate = vi.hoisted(() => vi.fn());

vi.mock('@/lib/router-compat', () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: '/project/p1/overview' }),
  useParams: () => ({ id: 'p1' }),
}));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    profile: { full_name: 'Test User' },
    signOut: vi.fn(),
    userOrgRoles: [{ organization: { id: 'org-1', name: 'IMIS, LLC' } }],
  }),
}));
vi.mock('@/hooks/useSidebarAttention', () => ({ useSidebarAttention: () => ({}) }));
vi.mock('@/components/auth/FeatureGate', () => ({ useFeatureEnabled: () => true }));
vi.mock('@/components/notifications', () => ({ NotificationSheet: () => null }));

afterEach(() => {
  cleanup();
  navigate.mockClear();
});

describe('Ontime.build brand mark', () => {
  it('shows the wordmark and goes to the dashboard when clicked', () => {
    const { container } = render(<BrandLockup />);
    expect(container.textContent).toContain('Ontime.build');
    fireEvent.click(screen.getByRole('button', { name: /Ontime\.build/i }));
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('stays on screen inside a project, where the dashboard sidebar is gone', async () => {
    const { ProjectSidebar } = await import('@/components/project/ProjectSidebar');
    const { container } = render(<ProjectSidebar />);
    expect(container.textContent).toContain('Ontime.build');
  });
});
