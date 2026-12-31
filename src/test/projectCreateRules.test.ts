import { describe, expect, it } from 'vitest';
import { canCreateProject, initialTMBuildingInfo, invitableRolesFor, projectCreateSteps, projectStepProblem, type ProjectDraft } from '@/lib/projectCreateRules';

const draft: ProjectDraft = {
  basics: { name: 'Smith Residence', projectType: '', address: '1 Main St', city: 'Aurora', state: 'CO', zip: '80014' },
  team: [],
  selfPerform: false,
  contractMode: 'fixed',
  tmScope: initialTMBuildingInfo,
  buildingType: null,
  otherProjectLabel: null,
  answers: {},
};
const gc = { id: 'g', companyName: 'Haley', contactName: '', contactEmail: 'h@x.co', role: 'General Contractor' as const };
const crew = { id: 'c', companyName: 'Ace', contactName: '', contactEmail: 'a@x.co', role: 'Crew' as const };

describe('New Project rules', () => {
  it('lets a General Contractor, Subcontractor or Supplier start a project, never a Crew', () => {
    expect((['GC', 'TC', 'SUPPLIER', 'FC'] as const).map(canCreateProject)).toEqual([true, true, true, false]);
    expect(invitableRolesFor('FC')).toEqual([]);
  });
  it('walks eight steps for a fixed contract, five for Remodel / T&M and four for a Supplier', () => {
    expect(projectCreateSteps('TC', 'fixed').map((s) => s.id)).toEqual(['basics', 'team', 'mode', 'contracts', 'building_type', 'scope_boundaries', 'scope', 'review']);
    expect(projectCreateSteps('GC', 'tm').map((s) => s.id)).toEqual(['basics', 'team', 'mode', 'building_info', 'review']);
    expect(projectCreateSteps('SUPPLIER', 'fixed').map((s) => s.id)).toEqual(['basics', 'team', 'building_info', 'review']);
  });
  it('needs the name and full address before leaving Basics', () => {
    expect(projectStepProblem('basics', draft, 'TC')).toBeNull();
    expect(projectStepProblem('basics', { ...draft, basics: { ...draft.basics, zip: '' } }, 'TC')).not.toBeNull();
  });
  it('needs a Subcontractor to name who it bills, and a crew or self-performing', () => {
    expect(projectStepProblem('team', draft, 'TC')).toContain('general contractor');
    expect(projectStepProblem('team', { ...draft, team: [gc] }, 'TC')).toContain('self-performing');
    expect(projectStepProblem('team', { ...draft, team: [gc], selfPerform: true }, 'TC')).toBeNull();
    expect(projectStepProblem('team', { ...draft, team: [gc, crew] }, 'TC')).toBeNull();
    expect(projectStepProblem('team', { ...draft, selfPerform: true }, 'GC')).toBeNull();
  });
  it('needs both contract values from a Subcontractor and one from a General Contractor', () => {
    expect(projectStepProblem('contracts', { ...draft, answers: { contract_value: 100000 } }, 'TC')).not.toBeNull();
    expect(projectStepProblem('contracts', { ...draft, answers: { contract_value: 100000, fc_contract_value: 60000 } }, 'TC')).toBeNull();
    expect(projectStepProblem('contracts', { ...draft, answers: { contract_value: 100000 } }, 'GC')).toBeNull();
    expect(projectStepProblem('contracts', draft, 'GC')).not.toBeNull();
  });
  it('needs a building type and foundation for Building Info', () => {
    expect(projectStepProblem('building_info', draft, 'TC')).not.toBeNull();
    expect(projectStepProblem('building_info', { ...draft, tmScope: { ...initialTMBuildingInfo, buildingType: 'custom_home', foundationType: 'Slab' } }, 'TC')).toBeNull();
  });
});
