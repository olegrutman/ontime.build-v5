const STATUS: Record<string, string> = { INVITED: "Waiting for your answer", ACCEPTED: "Accepted", DECLINED: "Declined" };

/** An invitation's status in plain words; one this version doesn't know reads "Other". */
export function invitationStatus(status: string): string {
  return STATUS[status] ?? "Other";
}

/** "Invited as Subcontractor by Haley Custom Homes", with whichever half is known. */
export function invitedLine(role: string, invitedBy: string | null): string {
  return invitedBy ? `Invited as ${role} by ${invitedBy}` : `Invited as ${role}`;
}
