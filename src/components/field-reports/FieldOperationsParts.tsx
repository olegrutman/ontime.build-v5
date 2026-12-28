import type { ReactNode } from 'react';
import { Link } from '@/lib/router-compat';
import { format } from 'date-fns';
import { AlertTriangle, ChevronDown, ClipboardList, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { FieldOperationsTodayStatus, FieldPulseDay, FieldPulseStatus } from '@/lib/fieldOperations';

export const PULSE_LABEL: Record<FieldPulseStatus, string> = {
  blocker: 'Blocker reported', pending: 'Awaiting review', released: 'Released', draft: 'Draft', none: 'No report',
};

// Navy, amber and neutrals only: status is carried by the label, never by green, red or pink.
const PULSE_CLASS: Record<FieldPulseStatus, string> = {
  blocker: 'border-primary bg-state-open-bg text-state-open-foreground',
  pending: 'border-primary bg-state-open-bg text-state-open-foreground',
  released: 'border-command bg-command text-white',
  draft: 'border-dashed border-muted-foreground/50 bg-card text-muted-foreground',
  none: 'border-border bg-muted/50 text-muted-foreground',
};

const STATUS_CLASS: Record<FieldOperationsTodayStatus['tone'], string> = {
  attention: 'border-primary/50 bg-state-open-bg text-state-open-foreground',
  done: 'border-command/20 bg-command/10 text-command',
  quiet: 'border-border bg-muted/50 text-muted-foreground',
};

export function FieldStatusPill({ status, className }: { status: FieldOperationsTodayStatus; className?: string | undefined }) {
  return (
    <span className={cn('inline-flex max-w-full shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs font-bold', STATUS_CLASS[status.tone], className)}>
      {status.blocker && <AlertTriangle size={13} className="shrink-0" />}
      {status.label}
    </span>
  );
}

interface PulseProps {
  pulse: FieldPulseDay[];
  /** Read before each day's label, e.g. the project name on the dashboard. */
  prefix?: string | undefined;
  label: string;
  onOpen: (reportId: string) => void;
  className?: string | undefined;
}

export function FieldPulseStrip({ pulse, prefix, label, onOpen, className }: PulseProps) {
  return (
    <div className={cn('grid min-w-0 grid-cols-5 gap-1', className)} aria-label={label}>
      {pulse.map((day) => {
        const date = new Date(`${day.date}T12:00:00`);
        const text = `${prefix ? `${prefix}, ` : ''}${format(date, 'EEEE, MMMM d')}: ${PULSE_LABEL[day.status]}`;
        return (
          <button key={day.date} type="button" disabled={!day.reportId} aria-label={text} title={text}
            onClick={() => day.reportId && onOpen(day.reportId)}
            className={cn('flex min-w-0 flex-col items-center rounded-md border px-1 py-1 transition-opacity hover:opacity-85 disabled:cursor-default disabled:hover:opacity-100', PULSE_CLASS[day.status])}>
            <span className="text-[9px] font-bold uppercase leading-tight opacity-80">{format(date, 'EEE')}</span>
            <span className="font-mono text-xs font-semibold leading-tight">{format(date, 'd')}</span>
          </button>
        );
      })}
    </div>
  );
}

export function FieldPulseLegend({ className }: { className?: string | undefined }) {
  const swatch = 'h-2.5 w-2.5 shrink-0 rounded-sm border';
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      <span className="inline-flex items-center gap-1.5"><span className={cn(swatch, 'border-command bg-command')} />Released</span>
      <span className="inline-flex items-center gap-1.5"><span className={cn(swatch, 'border-primary bg-primary')} />Needs review / blocker</span>
      <span className="inline-flex items-center gap-1.5"><span className={cn(swatch, 'border-border bg-muted')} />No report</span>
    </div>
  );
}

interface HeaderProps {
  headingId: string;
  subtitle: string;
  /** Omit to render the header without an open/close control (loading and error states). */
  collapsed?: boolean | undefined;
  onToggle?: (() => void) | undefined;
  bodyId?: string | undefined;
  /** Finishes the control's name: "Expand Field Operations {noun}". */
  noun?: string | undefined;
  children?: ReactNode | undefined;
}

/** The dark blue card header used across operational pages. */
export function FieldOperationsHeader({ headingId, subtitle, collapsed, onToggle, bodyId, noun = 'details', children }: HeaderProps) {
  return (
    <div className="flex items-center justify-between gap-3 bg-command px-3 py-3 text-white sm:px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white"><ClipboardList size={18} /></span>
        <div className="min-w-0">
          <h2 id={headingId} className="font-heading text-xl font-semibold leading-none text-white">Field Operations</h2>
          <p className="mt-1 break-words text-xs font-medium text-white/60">{subtitle}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {children}
        <Button asChild variant="outline" size="sm" className="hidden border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white sm:inline-flex">
          <Link to="/field-report-requests"><Settings2 />Report requests</Link>
        </Button>
        {onToggle && (
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 text-white hover:bg-white/10 hover:text-white"
            aria-label={`${collapsed ? 'Expand' : 'Collapse'} Field Operations ${noun}`}
            aria-expanded={!collapsed}
            aria-controls={collapsed ? undefined : bodyId}
            onClick={onToggle}
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', !collapsed && 'rotate-180')} />
          </Button>
        )}
      </div>
    </div>
  );
}
