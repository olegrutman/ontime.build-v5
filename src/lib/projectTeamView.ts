/** The project Team card's wording, read by the website's card and the phone's Team route. */
export const TEAM_ROLE_ORG_TYPE: Record<string, string> = {
  'General Contractor': 'GC',
  Subcontractor: 'TC',
  Crew: 'FC',
  Supplier: 'SUPPLIER',
};

/** The kind of company a team row stands for; any other role reads as a Supplier, as the card always did. */
export function teamMemberOrgType(role: string): string {
  return TEAM_ROLE_ORG_TYPE[role] ?? 'SUPPLIER';
}

/** "3 members", or "2/3 accepted" while someone has not answered. */
export function teamSubtitle(team: readonly { status: string }[]): string {
  const accepted = team.filter(m => m.status === 'Accepted').length;
  return team.length === accepted ? `${accepted} member${accepted !== 1 ? 's' : ''}` : `${accepted}/${team.length} accepted`;
}

export function materialsLine(materialResp: string | null | undefined): string | null {
  return materialResp ? `Materials: ${materialResp === 'GC' ? 'General Contractor' : 'Subcontractor'}` : null;
}

/** Only a General Contractor or a Subcontractor invites companies and resends invitations. */
export function canInviteToProject(orgType: string | null | undefined): boolean {
  return orgType === 'GC' || orgType === 'TC';
}
