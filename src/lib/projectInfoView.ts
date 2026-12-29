/**
 * Project Info as plain data: every field of the website's Project Information page with its saved value and
 * whether it counts as filled, the header's tags and figures, and how a value reads.
 * The website's page and the phone's Project Info route both build from it.
 */
import { infoContractValue, ownInfoContracts, type InfoContract } from './projectInfoAccess';

export type InfoFieldType = 'text' | 'number' | 'currency' | 'percent' | 'date' | 'select' | 'boolean';
export interface InfoOption { value: string; label: string }

/** How a saved field reads on a Project Info row. */
export function formatInfoValue(value: unknown, type: InfoFieldType, options?: InfoOption[]): string {
  if (value === null || value === undefined || value === '') return '—';
  if (type === 'boolean') return value ? 'Yes' : 'No';
  if (type === 'currency') return `$${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (type === 'percent') return `${value}%`;
  if (type === 'date') {
    try { return new Date(value as string).toLocaleDateString(); } catch { return String(value); }
  }
  if (type === 'select' && options) {
    return options.find(o => o.value === String(value))?.label ?? String(value);
  }
  if (type === 'number') return Number(value).toLocaleString();
  return String(value);
}

export const infoHas = (v: unknown) => v !== null && v !== undefined && v !== '' && v !== 0;
export const infoPrettify = (v?: string | null) => (v ? String(v).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : null);
export const infoMoney = (n: number | null | undefined) => `$${Number(n || 0).toLocaleString()}`;

const opts = (arr: string[]): InfoOption[] => arr.map(v => ({ value: v, label: infoPrettify(v) ?? v }));
export const INFO_OPTIONS = {
  projectType: opts(['residential', 'commercial', 'mixed_use', 'Remodel / T&M']),
  buildType: opts(['new_construction', 'renovation', 'addition']),
  contractMode: [{ value: 'fixed', label: 'Fixed Price' }, { value: 'tm', label: 'T&M / Remodel' }],
  status: opts(['draft', 'setup', 'active', 'on_hold', 'closed', 'archived']),
  homeType: opts(['custom_home', 'track_home', 'townhomes', 'apartments_mf', 'hotel_hospitality', 'senior_living']),
  foundation: ['Slab', 'Crawl', 'Basement', 'Pier'].map(v => ({ value: v, label: v })),
  garage: opts(['attached', 'detached', 'none']),
  markupVisibility: opts(['hidden', 'summary', 'detailed']),
};

type Row = Record<string, any>;
export interface InfoSource { project: Row; scope: Row | null }

export interface InfoField {
  label: string;
  /** Where the value is saved: a project column, the street inside the project's address, or a building column. */
  source: 'project' | 'address' | 'scope';
  key: string;
  type: InfoFieldType;
  value: unknown;
  filled: boolean;
  options?: InfoOption[] | undefined;
  mono?: boolean | undefined;
  placeholder?: string | undefined;
}

const field = (label: string, source: InfoField['source'], key: string, type: InfoFieldType, value: unknown, extra: Partial<InfoField> = {}): InfoField =>
  ({ label, source, key, type, value, filled: infoHas(value), ...extra });
const addressOf = (p: Row): Row | null => (p["address"] && typeof p["address"] === 'object' ? p["address"] : null);

export function infoDetailFields({ project: p }: InfoSource): InfoField[] {
  const addr = addressOf(p);
  return [
    field('Name', 'project', 'name', 'text', p["name"]),
    field('Status', 'project', 'status', 'select', p["status"], { options: INFO_OPTIONS.status }),
    field('Contract Mode', 'project', 'contract_mode', 'select', p["contract_mode"] || 'fixed', { options: INFO_OPTIONS.contractMode, filled: true }),
    field('Project Type', 'project', 'project_type', 'select', p["project_type"], { options: INFO_OPTIONS.projectType }),
    field('Build Type', 'project', 'build_type', 'select', p["build_type"], { options: INFO_OPTIONS.buildType }),
    field('Start Date', 'project', 'start_date', 'date', p["start_date"]),
    field('Street', 'address', 'street', 'text', addr?.["street"] ?? '', { placeholder: '123 Main St' }),
    field('City', 'address', 'city', 'text', p["city"]),
    field('State', 'address', 'state', 'text', p["state"]),
    field('Zip', 'address', 'zip', 'text', p["zip"]),
    field('Description', 'project', 'description', 'text', p["description"]),
  ];
}

export function infoBuildingFields({ scope: s }: InfoSource): InfoField[] {
  const scope = (label: string, key: string, type: InfoFieldType, extra: Partial<InfoField> = {}) => field(label, 'scope', key, type, s?.[key], extra);
  return [
    scope('Building Type', 'home_type', 'select', { options: INFO_OPTIONS.homeType }),
    field('Stories', 'scope', 'stories', 'number', s?.["stories"] ?? s?.["floors"]),
    scope('Total Sqft', 'total_sqft', 'number', { mono: true }),
    scope('Foundation', 'foundation_type', 'select', { options: INFO_OPTIONS.foundation }),
    ...(s?.["foundation_type"] === 'Basement' ? [scope('Basement Type', 'basement_type', 'text'), scope('Basement Finish', 'basement_finish', 'text')] : []),
    scope('Construction', 'construction_type', 'text'),
    scope('Framing', 'framing_method', 'text'),
    scope('Roof Type', 'roof_type', 'text'),
    scope('Stairs', 'stairs_type', 'text'),
    scope('# Buildings', 'num_buildings', 'number'),
    scope('# Units', 'num_units', 'number'),
    scope('Stories / Unit', 'stories_per_unit', 'number'),
    field('Shared Walls', 'scope', 'has_shared_walls', 'boolean', !!s?.["has_shared_walls"], { filled: !!s?.["has_shared_walls"] }),
    scope('Bedrooms', 'bedrooms', 'number'),
    scope('Bathrooms', 'bathrooms', 'number'),
    scope('Garage', 'garage_type', 'select', { options: INFO_OPTIONS.garage }),
    scope('Garage Cars', 'garage_cars', 'number'),
    scope('Lot (acres)', 'lot_size_acres', 'number'),
    scope('Scope Notes', 'scope_description', 'text'),
  ];
}

/** Retainage, mobilization and markup visibility are the General Contractor's settings. */
export function infoFinancialFields({ project: p }: InfoSource, isGC: boolean): InfoField[] {
  return [
    field('Sales Tax', 'project', 'sales_tax_rate', 'percent', p["sales_tax_rate"], { mono: true, filled: true }),
    field('Tax Jurisdiction', 'project', 'tax_jurisdiction_label', 'text', p["tax_jurisdiction_label"]),
    field('Labor Taxable', 'project', 'labor_taxable', 'boolean', !!p["labor_taxable"], { filled: true }),
    ...(isGC ? [
      field('Retainage', 'project', 'retainage_percent', 'percent', p["retainage_percent"], { mono: true, filled: true }),
      field('Retainage Release', 'project', 'retainage_release_trigger', 'text', p["retainage_release_trigger"]),
      field('Mobilization', 'project', 'mobilization_enabled', 'boolean', !!p["mobilization_enabled"], { filled: true }),
      field('Markup Visibility', 'project', 'tc_markup_visibility', 'select', p["tc_markup_visibility"], { options: INFO_OPTIONS.markupVisibility, filled: true }),
    ] : []),
  ];
}

export function infoApprovalFields({ project: p }: InfoSource): InfoField[] {
  return [
    field('Owner Threshold', 'project', 'owner_approval_threshold', 'currency', p["owner_approval_threshold"], { mono: true }),
    field('Owner Email', 'project', 'owner_approval_email', 'text', p["owner_approval_email"]),
    field('Architect Approval', 'project', 'architect_approval_required', 'boolean', !!p["architect_approval_required"], { filled: true }),
    field('Architect Email', 'project', 'architect_approval_email', 'text', p["architect_approval_email"]),
    field('Photos on Submit', 'project', 'require_photos_on_submit', 'boolean', !!p["require_photos_on_submit"], { filled: true }),
  ];
}

export const INFO_FEATURES: { key: string; label: string }[] = [
  { key: 'has_elevator', label: 'Elevator' }, { key: 'has_roof_deck', label: 'Roof Deck' },
  { key: 'has_covered_porches', label: 'Covered Porches' }, { key: 'has_balconies', label: 'Balconies' },
  { key: 'decking_included', label: 'Decking' }, { key: 'siding_included', label: 'Siding' },
  { key: 'fascia_included', label: 'Fascia' }, { key: 'soffit_included', label: 'Soffit' },
  { key: 'windows_included', label: 'Windows' }, { key: 'ext_doors_included', label: 'Exterior Doors' },
  { key: 'wrb_included', label: 'WRB / Housewrap' }, { key: 'decorative_included', label: 'Decorative' },
];

/** Share of every listed field that has a value, as a whole percent. */
export function infoCompleteness(fields: readonly { filled: boolean }[]): number {
  return fields.length ? Math.round((fields.filter(f => f.filled).length / fields.length) * 100) : 0;
}

export function infoLocation({ project: p }: InfoSource): string {
  return [addressOf(p)?.["street"], p["city"], p["state"], p["zip"]].filter(Boolean).join(', ');
}

/** The header's marks: status first, then the contract mode, project type and build type. */
export function infoTags({ project: p }: InfoSource): { label: string; isStatus: boolean }[] {
  const status = infoPrettify(p["status"]);
  return [status, p["contract_mode"] === 'tm' ? 'T&M / Remodel' : 'Fixed Price', infoPrettify(p["project_type"]), infoPrettify(p["build_type"])]
    .filter((t): t is string => !!t)
    .map(label => ({ label, isStatus: label === status }));
}

/** The six header figures. The contract figure is the viewer's own earning agreement, never another company's. */
export function infoStats(src: InfoSource, opts: { contracts: InfoContract[]; orgId: string | undefined; orgType: string | undefined; teamCount: number; completeness: number }): { label: string; value: string; mono?: boolean | undefined }[] {
  const { project: p, scope: s } = src;
  const contractTotal = infoContractValue(ownInfoContracts(opts.contracts, opts.orgId), opts.orgId, opts.orgType);
  const stories = s?.["stories"] ?? s?.["floors"];
  return [
    { label: opts.orgType === 'GC' ? 'Owner contract' : opts.orgType === 'SUPPLIER' ? 'Supply contract' : 'Your contract', value: contractTotal !== null ? infoMoney(contractTotal) : '—', mono: true },
    { label: 'Building', value: [infoPrettify(s?.["home_type"]), stories ? `${stories} story` : null].filter(Boolean).join(' · ') || '—' },
    { label: 'Size', value: s?.["total_sqft"] ? `${Number(s["total_sqft"]).toLocaleString()} sq ft` : '—', mono: true },
    { label: 'Start', value: p["start_date"] ? new Date(p["start_date"] + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—' },
    { label: 'Team', value: `${opts.teamCount} ${opts.teamCount === 1 ? 'company' : 'companies'}` },
    { label: 'Info complete', value: `${opts.completeness}%`, mono: true },
  ];
}

export function infoSubtitle(canEdit: boolean): string {
  return canEdit ? 'Project creator' : 'Read-only · Project details are managed by the creator';
}

/** "IMIS, LLC → Haley Custom Homes", falling back to each side's role. */
export function infoContractLabel(c: { from_role: string; to_role: string; from_org?: { name?: string | null } | null; to_org?: { name?: string | null } | null }): string {
  return `${c.from_org?.name || c.from_role} → ${c.to_org?.name || c.to_role}`;
}
