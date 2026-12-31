// The New Project wizard's steps and "can I go on?" rules, shared by the website's wizard and the phone's.
import type { Answers, BuildingType } from '@/lib/setupWizardRules';
import type { OrgType } from '@/types/organization';
import { TEAM_ROLES, type ProjectBasics, type TeamMember, type TeamRole } from '@/types/projectWizard';

export type ContractMode = 'fixed' | 'tm';

export interface TMBuildingInfo {
  materialResponsibility: 'GC' | 'TC' | 'SPLIT';
  buildingType: string;
  stories: number;
  foundationType: 'Slab' | 'Crawl Space' | 'Basement' | '';
  basementType?: 'Walkout' | 'Garden Level' | 'Standard' | undefined;
  basementFinish?: 'Finished' | 'Unfinished' | 'Partially Finished' | undefined;
  garageType: 'Attached' | 'Detached' | 'None';
  sidingIncluded: boolean;
  sidingMaterials: string[];
  totalSqft?: number | undefined;
}

export const initialTMBuildingInfo: TMBuildingInfo = {
  materialResponsibility: 'GC',
  buildingType: '',
  stories: 1,
  foundationType: '',
  garageType: 'None',
  sidingIncluded: false,
  sidingMaterials: [],
};

export interface ProjectCreateStep {
  id: string;
  label: string;
  description: string;
}

const FIXED_STEPS: ProjectCreateStep[] = [
  { id: 'basics', label: 'Project Basics', description: 'Name & location' },
  { id: 'team', label: 'Project Team', description: 'Who you bill & who bills you' },
  { id: 'mode', label: 'Contract Mode', description: 'Fixed or T&M' },
  { id: 'contracts', label: 'Contracts', description: 'Contract values' },
  { id: 'building_type', label: 'Building Type', description: 'What are you building?' },
  { id: 'scope_boundaries', label: 'Scope Boundaries', description: "What's in your scope?" },
  { id: 'scope', label: 'Scope', description: 'Scope & live SOV' },
  { id: 'review', label: 'Review', description: 'Review and create' },
];

const TM_STEPS: ProjectCreateStep[] = [
  { id: 'basics', label: 'Project Basics', description: 'Name & location' },
  { id: 'team', label: 'Project Team', description: 'Who you bill & who bills you' },
  { id: 'mode', label: 'Contract Mode', description: 'Fixed or T&M' },
  { id: 'building_info', label: 'Building Info', description: 'Building details for WOs' },
  { id: 'review', label: 'Review', description: 'Review and create' },
];

const SUPPLIER_STEPS: ProjectCreateStep[] = [
  { id: 'basics', label: 'Project Basics', description: 'Name & location' },
  { id: 'team', label: 'Project Team', description: 'Who you supply' },
  { id: 'building_info', label: 'Building Info', description: 'Structure & size' },
  { id: 'review', label: 'Review', description: 'Review and create' },
];

/** The steps a company of this kind walks through for this contract mode. */
export function projectCreateSteps(orgType: OrgType | null | undefined, mode: ContractMode): ProjectCreateStep[] {
  if (orgType === 'SUPPLIER') return SUPPLIER_STEPS;
  return mode === 'tm' ? TM_STEPS : FIXED_STEPS;
}

/** Which kinds of company may start a project. */
export function canCreateProject(orgType: OrgType | null | undefined): boolean {
  return orgType === 'GC' || orgType === 'TC' || orgType === 'SUPPLIER';
}

export function creatorRoleLabel(orgType: OrgType | null | undefined): string | null {
  return orgType === 'GC' ? 'General Contractor' : orgType === 'TC' ? 'Subcontractor' : orgType === 'SUPPLIER' ? 'Supplier' : null;
}

/** Roles that sit above the creator in the billing chain (creator bills them). */
export function upstreamRolesFor(orgType?: OrgType | null): TeamRole[] {
  if (orgType === 'TC') return ['General Contractor'];
  if (orgType === 'FC') return ['Subcontractor', 'General Contractor'];
  if (orgType === 'SUPPLIER') return ['General Contractor', 'Subcontractor'];
  return [];
}

/** Roles that sit below the creator in the billing chain (they bill the creator). */
export function downstreamRolesFor(orgType?: OrgType | null): TeamRole[] {
  if (orgType === 'GC') return ['Subcontractor', 'Crew'];
  if (orgType === 'TC') return ['Crew'];
  return [];
}

/** The roles a company of this kind may add to a project at all. */
export function invitableRolesFor(orgType?: OrgType | null): TeamRole[] {
  return TEAM_ROLES.filter((role) => {
    if (orgType === 'GC') return role === 'Subcontractor' || role === 'Crew' || role === 'Supplier';
    if (orgType === 'TC') return role === 'General Contractor' || role === 'Crew' || role === 'Supplier';
    if (orgType === 'FC') return false;
    if (orgType === 'SUPPLIER') return role === 'General Contractor' || role === 'Subcontractor';
    return true;
  });
}

export const roleRequiresTrade = (role: TeamRole) => role === 'Subcontractor' || role === 'Crew';

export function partiesStepComplete(team: TeamMember[], selfPerform: boolean, orgType?: OrgType | null): boolean {
  const upstream = upstreamRolesFor(orgType);
  const downstream = downstreamRolesFor(orgType);

  const upstreamOk = upstream.length === 0 || team.some((m) => upstream.includes(m.role));
  const downstreamOk = downstream.length === 0 || selfPerform || team.some((m) => downstream.includes(m.role));

  return upstreamOk && downstreamOk;
}

export interface ProjectDraft {
  basics: ProjectBasics;
  team: TeamMember[];
  selfPerform: boolean;
  contractMode: ContractMode;
  tmScope: TMBuildingInfo;
  buildingType: BuildingType | null;
  otherProjectLabel: string | null;
  answers: Answers;
}

const positive = (value: unknown) => typeof value === 'number' && value > 0;

/** Why this step can't be left yet, or null when it is complete. */
export function projectStepProblem(stepId: string | undefined, draft: ProjectDraft, orgType: OrgType | null | undefined): string | null {
  const { basics, team, selfPerform, tmScope, answers } = draft;
  switch (stepId) {
    case 'basics':
      return basics.name && basics.address && basics.city && basics.state && basics.zip ? null : 'Enter the project name, street address, city, state and ZIP.';
    case 'team': {
      if (partiesStepComplete(team, selfPerform, orgType)) return null;
      const upstream = upstreamRolesFor(orgType);
      const downstream = downstreamRolesFor(orgType);
      if (upstream.length > 0 && !team.some((m) => upstream.includes(m.role))) return `Add the ${upstream.join(' or ').toLowerCase()} you're working for.`;
      return `Add at least one ${downstream.join(' or ').toLowerCase()}, or turn on self-performing.`;
    }
    case 'building_info':
      return tmScope.buildingType && tmScope.stories >= 1 && tmScope.foundationType ? null : 'Choose the building type and the foundation type.';
    case 'contracts': {
      if (!positive(answers['contract_value'])) return orgType === 'GC' ? 'Enter the owner contract value.' : orgType === 'TC' ? 'Enter what the general contractor is paying you.' : 'Enter the contract value.';
      if (orgType === 'TC' && !positive(answers['fc_contract_value'])) return "Enter the crew contract value.";
      return null;
    }
    case 'building_type':
      return draft.buildingType ? null : 'Choose what you are building.';
    case 'mode':
    case 'scope_boundaries':
    case 'scope':
    case 'review':
      return null;
    default:
      return 'This step is not available.';
  }
}

/** What gets saved as the project's type. */
export function projectTypeLabel(draft: ProjectDraft, orgType: OrgType | null | undefined): string {
  if (orgType === 'SUPPLIER') return draft.tmScope.buildingType || '';
  return draft.contractMode === 'tm' ? 'Remodel / T&M' : draft.otherProjectLabel || draft.buildingType || '';
}
