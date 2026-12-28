import { ReactNode, useState } from 'react';
import { useRoleLabels } from '@/hooks/useRoleLabels';
import { RoleLabelsContext } from '@/contexts/RoleLabelsContext';
import { useNavigate } from '@/lib/router-compat';
import { ChevronDown, Download, Loader2, Settings } from 'lucide-react';
import { OntimeLogo } from '@/components/ui/OntimeLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarActionsContext } from './SidebarActionsContext';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';


const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-muted text-muted-foreground',
  setup: 'bg-state-open-bg text-state-open-foreground',
  active: 'bg-state-approved-bg text-state-approved-foreground',
  on_hold: 'bg-state-open-bg text-state-open-foreground',
  completed: 'bg-type-sov/10 text-type-sov',
  archived: 'bg-muted text-muted-foreground',
};

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  setup: 'Setup',
  active: 'Active',
  on_hold: 'On Hold',
  completed: 'Completed',
  archived: 'Archived',
};

interface ProjectShellProps {
  children: ReactNode;
  projectName: string;
  projectId: string;
  projectStatus: string;
  onStatusChange?: ((status: string) => void) | undefined;
}

export function ProjectShell({
  children,
  projectName,
  projectId,
  projectStatus,
  onStatusChange,
}: ProjectShellProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { profile, currentRole, signOut } = useAuth();
  const [downloading, setDownloading] = useState(false);
  const roleLabels = useRoleLabels(projectId);

  const initials = profile?.full_name
    ? profile.full_name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)
    : '?';

  const handleDownloadSummary = async () => {
    setDownloading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/project-summary-download?project_id=${projectId}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${session?.access_token}` },
      });
      if (!res.ok) throw new Error('Failed to generate summary');
      const html = await res.text();
      const blob = new Blob([html], { type: 'text/html' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${projectName.replace(/\s+/g, '-')}-Summary.html`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (err: any) {
      toast({ title: 'Download failed', description: err.message, variant: 'destructive' });
    } finally {
      setDownloading(false);
    }
  };

  const projectActions = (
    <>
{/* Status badge dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 gap-1 px-1.5">
                <Badge className={`${STATUS_COLORS[projectStatus] || STATUS_COLORS["draft"]} pointer-events-none text-[10px] px-1.5`}>
                  {STATUS_LABELS[projectStatus] || projectStatus}
                </Badge>
                <ChevronDown className="h-3 w-3 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {STATUS_OPTIONS.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  onClick={() => onStatusChange?.(option.value)}
                  className={projectStatus === option.value ? 'bg-muted' : ''}
                >
                  <Badge className={`${STATUS_COLORS[option.value]} mr-2`}>
                    {option.label}
                  </Badge>
                  {option.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Download */}
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0 hidden sm:flex" onClick={handleDownloadSummary} disabled={downloading}>
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          </Button>

          {/* Project Settings (tax, retainage, markup disclosure) */}
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            onClick={() => navigate(`/project/${projectId}/settings`)}
            title="Project settings"
            aria-label="Project settings"
          >
            <Settings className="h-4 w-4" />
          </Button>
    </>
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Context Bar */}
      <header className="fixed top-0 inset-x-0 z-50 h-[52px] flex lg:hidden items-center justify-between px-3 sm:px-4 bg-card/95 backdrop-blur-xl border-b border-border">
      {/* Left — Logo + Project name */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 min-w-0 hover:opacity-80 transition-opacity"
            aria-label="Back to dashboard"
          >
            <OntimeLogo className="w-7 h-7 shrink-0" />
            <span className="hidden sm:inline font-heading text-[1.1rem] font-extrabold tracking-[-0.3px] text-foreground leading-none shrink-0">
              Ontime<span className="text-primary">.build</span>
            </span>
            <span className="sm:hidden font-heading text-[1rem] font-extrabold tracking-[-0.3px] text-foreground leading-none">
              Ontime<span className="text-primary">.build</span>
            </span>

          </button>
        </div>

        {/* Right — Status, Download, Search, Notifications, Avatar */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {projectActions}

          {/* Avatar — mobile only, desktop uses sidebar */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full lg:hidden">
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="text-[10px] bg-primary text-primary-foreground">
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 lg:hidden">
              <DropdownMenuItem onClick={() => navigate('/profile')}>Profile</DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate('/settings')}>Settings</DropdownMenuItem>
              <DropdownMenuItem onClick={() => signOut()}>Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Content below bar */}
      <div className="flex flex-1 pt-[52px] lg:pt-0">
        <RoleLabelsContext.Provider value={roleLabels}>
          <SidebarActionsContext.Provider value={projectActions}>
            {children}
          </SidebarActionsContext.Provider>
        </RoleLabelsContext.Provider>
      </div>

      
    </div>
  );
}
