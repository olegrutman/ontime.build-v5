import { cn } from '@/lib/utils';
import type { SystemOption } from './types';

export const FALLBACK_LOCATIONS = [
  { id: 'l1', icon: '🏢', label: 'Level 1', sub: 'Ground floor' },
  { id: 'l2', icon: '🏢', label: 'Level 2', sub: 'Second floor' },
  { id: 'l3', icon: '🏗', label: 'Exterior', sub: 'Building exterior' },
  { id: 'l6', icon: '⊞', label: 'Other / Custom', sub: 'Specify location' },
];

export const SYSTEMS: SystemOption[] = [
  { id: 'floor', icon: '▭', label: 'Floor System', sub: 'Joists, subfloor, beams' },
  { id: 'wall', icon: '▮', label: 'Wall System', sub: 'Framing, sheathing' },
  { id: 'roof', icon: '◭', label: 'Roof System', sub: 'Rafters, ridge, sheathing' },
  { id: 'ceiling', icon: '▱', label: 'Ceiling System', sub: 'Joists, drops, soffits' },
  { id: 'exterior', icon: '◫', label: 'Exterior Envelope', sub: 'Siding, WRB, flashing' },
  { id: 'openings', icon: '⊟', label: 'Openings', sub: 'Windows, doors, ROs' },
  { id: 'deck', icon: '▥', label: 'Deck / Balcony', sub: 'Joists, decking' },
  { id: 'stair', icon: '⊿', label: 'Stair', sub: 'Stringers, treads' },
  { id: 'other', icon: '⊞', label: 'Other', sub: 'Specify system' },
];

export { CAUSES } from './causes';
export { floorLabel } from '@/lib/coBuilderCatalog';

export function Tile({ selected, onClick, icon, label, sub, badge }: {
  selected: boolean; onClick: () => void; icon: string; label: string; sub: string; badge?: string | undefined;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-sasha-tile={label}
      className={cn(
        'flex flex-col gap-1.5 p-3 rounded-lg border-[1.5px] text-left min-h-[64px] transition-all relative',
        selected
          ? 'bg-state-open-bg border-state-open shadow-[0_0_0_3px_rgba(245,166,35,0.12)]'
          : 'bg-background border-border hover:border-state-open/30 hover:bg-state-open-bg',
      )}
    >
      {badge && !selected && (
        <span className="absolute top-[7px] right-[7px] text-[0.55rem] font-extrabold px-1.5 py-px rounded-lg bg-state-open-bg text-state-open-foreground uppercase tracking-[0.4px]">
          {badge}
        </span>
      )}
      {selected && (
        <span className="absolute top-2 right-2 w-[18px] h-[18px] rounded-full bg-state-open text-white flex items-center justify-center text-[0.7rem] font-extrabold">
          ✓
        </span>
      )}
      <span className="text-lg">{icon}</span>
      <span className="text-[0.78rem] font-bold text-foreground leading-tight">{label}</span>
      <span className="text-[0.62rem] text-muted-foreground">{sub}</span>
    </button>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[0.6rem] font-bold text-muted-foreground uppercase tracking-[1.4px] mb-2.5 mt-6 flex items-center gap-2 after:content-[''] after:flex-1 after:h-px after:bg-border">
      {children}
    </p>
  );
}
