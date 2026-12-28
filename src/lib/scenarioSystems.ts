/**
 * Places the job-site situation library (co_scenarios, grouped by system_tag)
 * inside the builder's catalog systems, so situations appear only after the
 * user has chosen where the work is and which part of the building it is.
 */
export interface ScenarioSummary {
  id: string;
  name: string;
  system_tag: string | null;
  project_types: string[] | null;
  problem_tags: string[] | null;
}

/** Library system_tag → catalog system ids (picker-v3/catalog SYSTEMS). */
export const SCENARIO_TAG_SYSTEMS: Record<string, string[]> = {
  'Walls': ['framing_wall'],
  'Floor / ceiling system': ['framing_floor'],
  'Roof trusses': ['framing_roof'],
  'Stairs': ['stairs'],
  'Hardware / steel': ['framing_wall', 'framing_floor', 'framing_roof'],
  'Fascia / soffit': ['siding', 'roofing'],
  'Siding': ['siding'],
  'Windows / patio doors': ['windows', 'exterior_doors'],
  'Balcony / deck': ['deck'],
  'Drop ceiling': ['drywall', 'framing_floor'],
  'Decorative woodwork': ['siding', 'trim'],
};

const PROJECT_TYPE_ALIASES: Record<string, string> = {
  single_family_home: 'single_family',
  apartments_mf: 'apartment',
  apartments: 'apartment',
  multifamily: 'apartment',
  multi_family: 'apartment',
  townhouse: 'townhome',
  remodel_t_and_m: 'remodel',
  remodel_tandm: 'remodel',
};

export function scenarioProjectType(projectType: string | null | undefined): string | null {
  if (!projectType) return null;
  const key = projectType.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return PROJECT_TYPE_ALIASES[key] ?? key;
}

/** Library tags whose situations belong to one catalog system. */
export function scenarioTagsForSystem(systemId: string | null): string[] {
  if (!systemId) return [];
  return Object.keys(SCENARIO_TAG_SYSTEMS).filter(tag => SCENARIO_TAG_SYSTEMS[tag]!.includes(systemId));
}

/**
 * Situations for one system. Those written for the project's building type come
 * first; when none match that type, the system's whole list is shown rather
 * than an empty one.
 */
export function scenariosForSystem<T extends ScenarioSummary>(
  scenarios: T[], systemId: string | null, projectType?: string | null,
): T[] {
  const tags = new Set(scenarioTagsForSystem(systemId));
  const inSystem = scenarios.filter(s => !!s.system_tag && tags.has(s.system_tag));
  const type = scenarioProjectType(projectType);
  if (!type) return inSystem;
  const typed = inSystem.filter(s => !s.project_types?.length || s.project_types.includes(type));
  return typed.length > 0 ? typed : inSystem;
}

export const scenarioLineKey = (lineId: string) => `sl:${lineId}`;
export const isCustomWorkKey = (key: string) => key.startsWith('custom:');
