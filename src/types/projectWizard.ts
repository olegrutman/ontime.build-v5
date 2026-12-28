// New Project Wizard Types - Simplified for jobsite use

export const PROJECT_TYPES = [
  'Single Family',
  'Townhome',
  'Multifamily 3-5',
  'Multifamily 6+',
  'Hospitality',
  'Mixed-Use',
  'Senior Living',
  'Industrial',
] as const;

export type ProjectType = typeof PROJECT_TYPES[number];

export const US_STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'
] as const;

export const TEAM_ROLES = [
  'General Contractor',
  'Subcontractor', 
  'Crew',
  'Supplier',
] as const;

export type TeamRole = typeof TEAM_ROLES[number];

export const TRADES = [
  'Framer', 'Drywall', 'Electrician', 'Plumber', 'HVAC',
  'Roofer', 'Siding', 'Concrete', 'Painter', 'Flooring',
  'Cabinets', 'Insulation', 'Masonry', 'Windows/Doors', 'Other'
] as const;

export type Trade = typeof TRADES[number];

export interface TeamMember {
  id: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  role: TeamRole;
  trade?: Trade | undefined;
  tradeCustom?: string | undefined;
  /** Set when selecting an existing org from search */
  orgId?: string | undefined;
  /** Set when selecting an existing user from search */
  userId?: string | undefined;
}

export interface ProjectContract {
  toTeamMemberId: string;
  contractSum: number;
  retainagePercent: number;
  allowMobilization: boolean;
  notes?: string | undefined;
  // Who is responsible for material costs (GC or TC)
  materialResponsibility?: 'GC' | 'TC' | undefined;
}

export interface ProjectBasics {
  name: string;
  projectType: ProjectType | '';
  address: string;
  city: string;
  state: string;
  zip: string;
  startDate?: string | undefined;
}

export interface ScopeDetails {
  // Single Family fields
  homeType?: 'Custom Home' | 'Track Home' | undefined;
  floors?: number | undefined;
  foundationType?: 'Slab' | 'Crawl Space' | 'Basement' | undefined;
  basementType?: 'Walkout' | 'Garden Level' | 'Standard' | undefined;
  basementFinish?: 'Finished' | 'Unfinished' | 'Partially Finished' | undefined;
  stairsType?: 'Field Built' | 'Manufactured' | 'Both' | undefined;
  hasElevator?: boolean | undefined;
  shaftType?: string | undefined;
  shaftTypeNotes?: string | undefined;
  roofType?: 'Gable' | 'Hip' | 'Flat' | 'Mixed' | undefined;
  hasRoofDeck?: boolean | undefined;
  roofDeckType?: 'Framed' | 'Concrete' | 'Other' | undefined;
  hasCoveredPorches?: boolean | undefined;
  hasBalconies?: boolean | undefined;
  balconyType?: string | undefined;
  deckingIncluded?: boolean | undefined;
  deckingType?: string | undefined;
  deckingTypeOther?: string | undefined;
  sidingIncluded?: boolean | undefined;
  sidingMaterials?: string[] | undefined;
  sidingMaterialOther?: string | undefined;
  decorativeIncluded?: boolean | undefined;
  decorativeItems?: string[] | undefined;
  decorativeItemOther?: string | undefined;
  fasciaIncluded?: boolean | undefined;
  soffitIncluded?: boolean | undefined;
  fasciaSoffitMaterial?: string | undefined;
  fasciaSoffitMaterialOther?: string | undefined;
  windowsIncluded?: boolean | undefined;
  wrbIncluded?: boolean | undefined;
  extDoorsIncluded?: boolean | undefined;
  extDoorTypes?: string[] | undefined;
  roofDeckFinish?: 'Finished' | 'Unfinished' | undefined;
  roofDeckDecking?: string | undefined;
  // Multi-building fields
  numBuildings?: number | undefined;
  stories?: number | undefined;
  constructionType?: string | undefined;
  constructionTypeOther?: string | undefined;
  // Townhome/Duplex specific
  numUnits?: number | undefined;
  storiesPerUnit?: number | undefined;
  hasSharedWalls?: boolean | undefined;
  // New sizing & method fields
  totalSqft?: number | undefined;
  lotSizeAcres?: number | undefined;
  bedrooms?: number | undefined;
  bathrooms?: number | undefined;
  garageType?: 'Attached' | 'Detached' | 'None' | undefined;
  garageCars?: number | undefined;
  framingMethod?: 'Stick Frame' | 'Panelized' | 'Hybrid' | undefined;
}

export interface NewProjectWizardData {
  basics: ProjectBasics;
  team: TeamMember[];
  scope: ScopeDetails;
  contracts: ProjectContract[];
  projectId?: string | undefined; // Set after basics are saved
}

export const WIZARD_STEPS = [
  { id: 'basics', label: 'Project Basics', description: 'Name, type, and location' },
  { id: 'team', label: 'Project Team', description: 'Invite contractors and crew' },
  { id: 'review', label: 'Review', description: 'Review and create' },
] as const;

export const SIDING_MATERIALS = [
  'Fiber Cement', 'Vinyl', 'Wood', 'Metal', 'Other'
] as const;

export const DECORATIVE_ITEMS = [
  'Corbels', 'Columns', 'Decorative Beams', 'Brackets', 'Faux Trusses', 'Other'
] as const;

export const FASCIA_SOFFIT_MATERIALS = [
  'Wood', 'Fiber Cement', 'Metal', 'Vinyl', 'T&G Wood', 'Other'
] as const;

export const EXTERIOR_DOOR_TYPES = ['Patio Doors', 'Entry Doors', 'Garage Doors'] as const;

export const BALCONY_TYPES = [
  'Cantilever Framed', 'Ledger Supported', 'Pre-fab System', 'Other'
] as const;

export const DECKING_TYPES = [
  'Wood Framed', 'Composite', 'Waterproof Deck System', 'Other'
] as const;

export const CONSTRUCTION_TYPES = [
  'Wood Frame', 'Podium (wood over concrete)', 'Mixed Use', 'Other'
] as const;

export const GARAGE_TYPES = ['Attached', 'Detached', 'None'] as const;

export const FRAMING_METHODS = ['Stick Frame', 'Panelized', 'Hybrid'] as const;
