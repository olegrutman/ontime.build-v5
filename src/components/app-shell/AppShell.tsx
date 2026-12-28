import { ReactNode, useState, useEffect } from 'react';
import { useLocation, useNavigate } from '@/lib/router-compat';
import { ChevronLeft, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ContextBar } from './ContextBar';
import { CommandPalette } from './CommandPalette';
import { MobileBottomNav } from './MobileBottomNav';
import { DashboardSidebar } from './DashboardSidebar';

interface AppShellProps {
  children: ReactNode;
  title?: string | undefined;
  subtitle?: string | undefined;
  showNewButton?: boolean | undefined;
  onNewClick?: (() => void) | undefined;
  newButtonLabel?: string | undefined;
  fullWidth?: boolean | undefined;
}

export function AppShell({
  children,
  title,
  subtitle,
  showNewButton,
  onNewClick,
  newButtonLabel,
  fullWidth,
}: AppShellProps) {
  const [cmdOpen, setCmdOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Top-level bottom-nav destinations have no back button on mobile
  const TOP_LEVEL_PATHS = new Set(['/dashboard', '/partners', '/reminders', '/rfis']);
  const showMobileBack = !TOP_LEVEL_PATHS.has(location.pathname);

  // Global ⌘K toggle
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Build breadcrumbs from title + route
  const breadcrumbs: { label: string; onClick?: (() => void) | undefined }[] = [
    { label: 'Home', onClick: () => window.location.assign('/dashboard') },
  ];

  if (title && title !== 'Dashboard') {
    breadcrumbs.push({ label: title });
  } else if (title === 'Dashboard') {
    breadcrumbs[0] = { label: 'Dashboard' };
  }

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar — desktop only */}
      <DashboardSidebar />

      <div className="flex min-w-0 flex-col flex-1 lg:ml-[200px] xl:ml-[220px]">
        <ContextBar
          showNewButton={showNewButton}
          onNewClick={onNewClick}
          newButtonLabel={newButtonLabel}
        />

        {/* Page title band — mobile only */}
        {title && (
          <div className="pt-[52px] px-4 pb-0 lg:hidden">
            <div className="pt-3 pb-2 flex items-start gap-1">
              {showMobileBack && (
                <button
                  onClick={() => navigate(-1)}
                  className="shrink-0 -ml-2 mt-0.5 p-1 rounded-md text-muted-foreground hover:text-foreground transition-colors"
                  aria-label="Go back"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}
              <div className="min-w-0">
                <h1 className="font-heading text-[1.4rem] font-black text-foreground leading-tight">{title}</h1>
                {subtitle && (
                  <p className="text-[0.72rem] text-muted-foreground mt-0.5">{subtitle}</p>
                )}
              </div>
            </div>
          </div>
        )}

        <main className={`flex-1 overflow-auto ${title ? '' : 'pt-[52px] lg:pt-0'}`}>
          <div className={cn("w-full py-4 sm:py-6 pb-24 lg:pb-6", fullWidth ? "px-0" : "max-w-7xl mx-auto px-3 sm:px-5 md:px-6")}>
            {showNewButton && (
              <div className="hidden lg:flex justify-end mb-3 px-3">
                <Button size="sm" onClick={onNewClick} className="gap-1.5" data-sasha-target={newButtonLabel === 'New Project' ? 'create-project' : undefined}>
                  <Plus className="h-4 w-4" />
                  {newButtonLabel || 'New'}
                </Button>
              </div>
            )}
            {children}
          </div>
        </main>

        <MobileBottomNav />
        <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
      </div>
    </div>
  );
}
