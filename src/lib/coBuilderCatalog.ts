import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { LocationType } from '@/components/change-orders/picker-v3/catalog';

/**
 * The step-by-step builder's project-driven lists, shared by the website's builder and the phone's:
 * where the work can be on this building, and the order building parts are offered in.
 */
export function floorLabel(n: number): string {
  switch (n) {
    case 1: return 'Main Floor';
    case 2: return 'Second Floor';
    case 3: return 'Third Floor';
    case 4: return 'Fourth Floor';
    case 5: return 'Fifth Floor';
    default: return `Level ${n}`;
  }
}


export interface BuilderLocation {
  id: string;
  icon: string;
  label: string;
  sub: string;
  /** Catalog location type — drives the System step's allowed set. */
  type: LocationType;
}

const FALLBACK_LOCATIONS: BuilderLocation[] = [
  { id: 'l1',  icon: '🏢', label: 'Level 1',          sub: 'Ground floor',           type: 'interior-floor' },
  { id: 'l2',  icon: '🏢', label: 'Level 2',          sub: 'Second floor',           type: 'interior-floor' },
  { id: 'ext', icon: '🏗', label: 'Exterior',         sub: 'Building exterior',      type: 'exterior-zone' },
  { id: 'site',icon: '⊞',  label: 'Site',             sub: 'Sitework / landscape',   type: 'site' },
];

export function buildLocations(scope: any): BuilderLocation[] {
  if (!scope) return FALLBACK_LOCATIONS;
  const locs: BuilderLocation[] = [];
  const floors = scope.floors ?? scope.stories ?? 1;
  const numBuildings = scope.num_buildings ?? 1;

  const foundation = (scope.foundation_type ?? '').toString().toLowerCase();
  const hasBasement = foundation.includes('basement') || !!scope.basement_type;

  // Site & foundation are always available so users can route sitework / footings.
  locs.push({ id: 'site', icon: '⊞', label: 'Site', sub: 'Sitework, paving, landscape', type: 'site' });
  locs.push({
    id: 'foundation',
    icon: '▭',
    label: 'Foundation',
    sub: scope.foundation_type ?? 'Footings / slab / walls',
    type: 'foundation',
  });

  if (hasBasement) {
    locs.push({
      id: 'basement',
      icon: '⬇',
      label: 'Basement',
      sub: scope.basement_type ? `Ground level · ${scope.basement_type}` : 'Ground level',
      type: 'basement',
    });
  }

  for (let f = 1; f <= Math.min(floors, 8); f++) {
    const label = floorLabel(f);
    const sub = !hasBasement && f === 1 ? `Ground level · Level ${f}` : `Level ${f}`;
    locs.push({ id: `floor-${f}`, icon: '🏢', label, sub, type: 'interior-floor' });
  }

  locs.push({ id: 'attic', icon: '◮', label: 'Attic', sub: 'Above ceiling', type: 'attic' });

  if (scope.roof_type) {
    locs.push({ id: 'roof', icon: '△', label: 'Roof', sub: scope.roof_type, type: 'roof' });
  } else {
    locs.push({ id: 'roof', icon: '△', label: 'Roof', sub: 'Above top floor', type: 'roof' });
  }

  locs.push({ id: 'ext-wall', icon: '▮', label: 'Exterior Walls', sub: 'Siding, sheathing, windows', type: 'exterior-wall' });
  locs.push({ id: 'ext-zone', icon: '🏗', label: 'Exterior Zone', sub: 'Facade, porch, balcony', type: 'exterior-zone' });

  if (numBuildings > 1) {
    for (let b = 2; b <= Math.min(numBuildings, 6); b++) {
      locs.push({ id: `bldg-${b}`, icon: '🏠', label: `Building ${b}`, sub: `Structure ${b}`, type: 'interior-floor' });
    }
  }
  if (scope.has_balconies) locs.push({ id: 'balcony', icon: '▥', label: 'Balcony', sub: scope.balcony_type ?? 'Exterior platform', type: 'exterior-zone' });
  if (scope.decking_included) locs.push({ id: 'deck', icon: '▥', label: 'Deck', sub: scope.decking_type ?? 'Exterior deck', type: 'exterior-zone' });
  if (scope.has_garage) locs.push({ id: 'garage', icon: '🚪', label: 'Garage', sub: 'Attached structure', type: 'garage' });

  return locs;
}


// Loose grouping for the picker — purely cosmetic, ordering only.
export const SYSTEM_GROUPS: { label: string; ids: string[] }[] = [
  { label: 'Structural / Shell',   ids: ['excavation','footings','foundation_wall','slab','framing_floor','framing_wall','framing_roof','stairs','deck','sheathing'] },
  { label: 'Envelope',             ids: ['roofing','siding','windows','exterior_doors','waterproofing','insulation'] },
  { label: 'Interior Finishes',    ids: ['drywall','paint','flooring','tile','interior_doors','trim','cabinets','countertops','appliances'] },
  { label: 'MEP',                  ids: ['plumbing_rough','plumbing_fix','electrical_rough','electrical_dev','lighting','hvac_duct','hvac_equip','low_voltage','fire_protection'] },
  { label: 'Site',                 ids: ['sitework','paving','landscape','fencing'] },
];


/** The building facts the location step is drawn from: the saved scope record, else the setup answers. */
export async function loadBuilderScope(client: SupabaseClient<Database>, projectId: string): Promise<any> {
  const { data: details } = await client
    .from('project_scope_details')
    .select('*')
    .eq('project_id', projectId)
    .maybeSingle();
  if (details) return details;

  const { data: answers } = await client
    .from('project_setup_answers')
    .select('field_key, value')
    .eq('project_id', projectId);
  if (!answers || answers.length === 0) return null;

  const map: Record<string, any> = {};
  for (const row of answers) map[row.field_key] = row.value;

  const truthy = (v: any) => v === true || v === 'yes' || v === 'true';
  const stories = Number(map["stories"]) || Number(map["floors"]) || 1;
  const hasBasement = truthy(map["has_basement"]) || !!map["basement_type"];
  const basementLabel = truthy(map["basement_walkout"])
    ? 'Walkout'
    : (typeof map["basement_type"] === 'string' ? map["basement_type"] : null);

  return {
    floors: stories,
    stories,
    foundation_type: hasBasement ? 'basement' : (map["foundation_type"] ?? null),
    basement_type: basementLabel,
    roof_type: typeof map["roof_type"] === 'string' ? map["roof_type"] : null,
    has_balconies: truthy(map["has_balconies"]),
    decking_included: truthy(map["has_rooftop_deck"]) || truthy(map["decking_included"]),
    has_garage: truthy(map["has_garage"]),
    num_buildings: Number(map["num_buildings"]) || 1,
    home_type: map["home_type"] ?? map["building_type"] ?? null,
  } as any;
}
