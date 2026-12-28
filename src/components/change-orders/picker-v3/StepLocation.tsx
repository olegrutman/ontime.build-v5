import { Switch } from '@/components/ui/switch';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { PickerState, PickerAction } from './types';
import { Tile, SectionLabel } from './sharedPicker';
import { buildLocations, loadBuilderScope, type BuilderLocation as LocationOption } from '@/lib/coBuilderCatalog';

interface StepLocationProps {
  state: PickerState;
  dispatch: React.Dispatch<PickerAction>;
  projectId: string;
}

export function StepLocation({ state, dispatch, projectId }: StepLocationProps) {
  const cur = state.items[state.currentItemIndex];

  const { data: scopeDetails } = useQuery({
    queryKey: ['picker-scope', projectId],
    enabled: !!projectId,
    staleTime: Infinity,
    queryFn: () => loadBuilderScope(supabase, projectId),
  });

  const locations = buildLocations(scopeDetails);

  const handleLocClick = (loc: LocationOption) => {
    const has = cur!.locations.includes(loc.label);
    if (cur!.multiLocation) {
      if (has) {
        const idx = cur!.locations.indexOf(loc.label);
        const nextLocs = cur!.locations.filter((_, i) => i !== idx);
        const nextTypes = cur!.locationTypes.filter((_, i) => i !== idx);
        dispatch({ type: 'SET_LOCATION', locations: nextLocs, locationTypes: nextTypes });
      } else {
        dispatch({
          type: 'SET_LOCATION',
          locations: [...cur!.locations, loc.label],
          locationTypes: [...cur!.locationTypes, loc.type],
        });
      }
    } else {
      dispatch({ type: 'SET_LOCATION', locations: [loc.label], locationTypes: [loc.type] });
    }
  };

  return (
    <div>
      <div className="mb-3.5">
        <p className="text-[0.6rem] font-bold text-state-open-foreground uppercase tracking-[1.5px] mb-1">
          Step 1 of 6 · Where
        </p>
        <h2 className="font-heading text-[1.6rem] font-black text-foreground leading-tight tracking-tight">
          Where is the work?
        </h2>
        <p className="text-[0.78rem] text-muted-foreground mt-1 max-w-xl leading-relaxed">
          Pick the building position. The systems available next depend on where you're working.
        </p>
      </div>

      <SectionLabel>Building Position</SectionLabel>

      <div className="flex items-center gap-3 p-3 bg-background border rounded-lg mb-3.5">
        <Switch
          checked={cur!.multiLocation}
          onCheckedChange={() => dispatch({ type: 'TOGGLE_MULTI_LOCATION' })}
        />
        <div className="flex-1">
          <p className="text-[0.82rem] font-bold text-foreground">Apply to multiple locations</p>
          <p className="text-[0.7rem] text-muted-foreground">Same work, different spots — quantities multiply</p>
        </div>
        {cur!.multiLocation && cur!.locations.length > 0 && (
          <span className="text-[0.72rem] font-semibold font-mono text-state-open-foreground bg-state-open-bg px-2.5 py-0.5 rounded-full">
            {cur!.locations.length} selected
          </span>
        )}
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2 mb-2">
        {locations.map((loc) => (
          <Tile
            key={loc.id}
            selected={cur!.locations.includes(loc.label)}
            onClick={() => handleLocClick(loc)}
            icon={loc.icon}
            label={loc.label}
            sub={loc.sub}
          />
        ))}
      </div>
    </div>
  );
}
