import { useNavigate } from '@/lib/router-compat';
import { useDemo } from '@/contexts/DemoContext';
import { X, RotateCcw } from 'lucide-react';

import { toast } from 'sonner';
import type { DemoRole } from '@/data/demoData';

const DEMO_ROLES: { value: DemoRole; label: string }[] = [
  { value: 'GC', label: 'General Contractor' },
  { value: 'TC', label: 'Subcontractor' },
  { value: 'FC', label: 'Crew' },
  { value: 'SUPPLIER', label: 'Supplier' },
];

export function DemoBanner() {
  const { isDemoMode, demoRole, exitDemo, resetStore, switchRole } = useDemo();
  const navigate = useNavigate();

  if (!isDemoMode) return null;

  const handleExit = () => {
    exitDemo();
    navigate('/');
  };

  const handleReset = () => {
    resetStore();
    toast.success('Demo data reset to initial state');
  };

  const handleSwitch = (role: DemoRole) => {
    if (role === demoRole) return;
    switchRole(role);
    const label = DEMO_ROLES.find(r => r.value === role)?.label ?? role;
    toast.success(`Viewing as ${label}`);
  };

  return (
    <div className="sticky top-0 z-50 bg-foreground/95 text-background px-3 h-7 flex items-center justify-between gap-3 text-[11px] backdrop-blur">
      <div className="flex items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
          Demo
        </span>
        <span className="hidden md:inline text-background/60">
          Isolated test data — no real records affected
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <label className="sr-only" htmlFor="demo-role-switcher">Switch test company role</label>
        <select
          id="demo-role-switcher"
          aria-label="Switch test company role"
          value={demoRole ?? ''}
          onChange={(event) => handleSwitch(event.target.value as DemoRole)}
          className="h-6 max-w-36 rounded border border-background/20 bg-background/15 px-1.5 text-[10px] font-semibold text-background outline-hidden sm:max-w-48 sm:px-2 sm:text-[11px]"
        >
          {DEMO_ROLES.map((role) => (
            <option key={role.value} value={role.value} className="bg-card text-card-foreground">
              {role.label}
            </option>
          ))}
        </select>
        <button
          onClick={handleReset}
          className="inline-flex items-center gap-1 text-background/70 hover:text-background uppercase tracking-wider text-[10px] font-semibold"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
        <button
          onClick={handleExit}
          className="inline-flex items-center gap-1 text-background/70 hover:text-background uppercase tracking-wider text-[10px] font-semibold"
        >
          <X className="w-3 h-3" />
          Exit
        </button>
      </div>
    </div>
  );
}
