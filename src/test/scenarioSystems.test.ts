import { describe, expect, it } from 'vitest';
import { SCENARIO_TAG_SYSTEMS, scenariosForSystem, scenarioProjectType } from '@/lib/scenarioSystems';
import { SYSTEMS, LOCATION_SYSTEMS } from '@/components/change-orders/picker-v3/catalog';

const s = (id: string, system_tag: string, project_types: string[] | null = null) =>
  ({ id, name: id, system_tag, project_types, problem_tags: null });

describe('job-site situations inside the builder', () => {
  it('shows only situations for the chosen building part', () => {
    const all = [s('a', 'Walls'), s('b', 'Siding'), s('c', 'Hardware / steel')];
    expect(scenariosForSystem(all, 'framing_wall').map(x => x.id)).toEqual(['a', 'c']);
    expect(scenariosForSystem(all, 'siding').map(x => x.id)).toEqual(['b']);
    expect(scenariosForSystem(all, 'plumbing_rough')).toEqual([]);
    expect(scenariosForSystem(all, null)).toEqual([]);
  });

  it('prefers the project building type and falls back to the whole list', () => {
    const all = [s('a', 'Walls', ['apartment']), s('b', 'Walls', ['single_family'])];
    expect(scenariosForSystem(all, 'framing_wall', 'Single Family Home').map(x => x.id)).toEqual(['b']);
    expect(scenariosForSystem(all, 'framing_wall', 'Warehouse').map(x => x.id)).toEqual(['a', 'b']);
    expect(scenarioProjectType('Apartments (MF)')).toBe('apartment');
  });

  it('every library group lands on a building part that some location offers', () => {
    const reachable = new Set(Object.values(LOCATION_SYSTEMS).flat());
    for (const ids of Object.values(SCENARIO_TAG_SYSTEMS)) {
      for (const id of ids) {
        expect(SYSTEMS[id], id).toBeTruthy();
        expect(reachable.has(id), id).toBe(true);
      }
    }
  });
});
