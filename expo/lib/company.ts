import type { GetCompanyTeamOutput, GetPartnersOutput } from "./api.gen";

export type TeamMember = GetCompanyTeamOutput["members"][number];
type PartnerGroup = GetPartnersOutput["companies"][number];

/** Groups with only the rows that match what was typed; a group left empty is dropped. */
export function filterPartners(groups: PartnerGroup[], query: string): PartnerGroup[] {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return groups;
  return groups.map((group) => ({ ...group, rows: group.rows.filter((row) => row.search.includes(wanted)) })).filter((group) => group.rows.length > 0);
}

export function partnerCount(groups: PartnerGroup[]): number {
  return groups.reduce((sum, group) => sum + group.rows.length, 0);
}

/** The switches as they stand on screen: what was saved, with unsaved changes on top. */
export function switchValues(member: Pick<TeamMember, "permissions">, changed: Record<string, boolean>): Record<string, boolean> {
  return Object.fromEntries(member.permissions.map((permission) => [permission.key, changed[permission.key] ?? permission.value]));
}

/** Only the switches that differ from what is saved; empty means nothing to save. */
export function changedSwitches(member: Pick<TeamMember, "permissions">, changed: Record<string, boolean>): Record<string, boolean> {
  return Object.fromEntries(member.permissions.filter((permission) => changed[permission.key] !== undefined && changed[permission.key] !== permission.value).map((permission) => [permission.key, changed[permission.key] as boolean]));
}

/** Taking this person off would leave nobody assigned to the project, so the app asks first. */
export function leavesProjectEmpty(member: Pick<TeamMember, "assignedProjectIds">, project: { id: string; people: number }, active: boolean): boolean {
  return !active && project.people === 1 && member.assignedProjectIds.includes(project.id);
}

/** Why an invitation can't be sent yet. */
export function inviteProblem(email: string, role: string | null, roles: readonly unknown[]): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "Enter the person's email address.";
  if (roles.length > 1 && !role) return "Choose a role for this person.";
  return null;
}
