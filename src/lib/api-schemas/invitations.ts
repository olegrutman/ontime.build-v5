import { z } from "zod/v4";

/** An invitation for the signed-in person's company to join a project. */
export const Invitation = z.object({
  projectId: z.uuid(),
  projectName: z.string(),
  address: z.string().nullable(),
  // The company that sent the invitation, when the caller may read its name.
  invitedBy: z.string().nullable(),
  // What the company is invited as: "Subcontractor", "Crew", "Supplier", "General Contractor".
  role: z.string(),
  // The person's company the invitation is for.
  company: z.string().nullable(),
  invitedAt: z.iso.datetime({ offset: true }).nullable(),
  // INVITED, ACCEPTED or DECLINED, as saved.
  status: z.string(),
  canDecide: z.boolean(),
  // Why it can't be answered here; null when it can, or it is already answered.
  note: z.string().nullable(),
});

export const InvitationInput = z.object({ projectId: z.uuid() });

const ROLE: Record<string, string> = { GC: "General Contractor", TC: "Subcontractor", FC: "Crew", SUPPLIER: "Supplier" };

/** The invited role in full words; never a role code. */
export function invitedRoleLabel(role: string | null): string {
  return role ? (ROLE[role] ?? "Project company") : "Project company";
}

/**
 * Why a waiting invitation can't be answered from the phone; null when it can. The website's rule: a project
 * manager (or a Supplier) answers, for the company their account belongs to first.
 */
export function invitationBlocker(input: { status: string; mayAnswer: boolean; forMainCompany: boolean }): string | null {
  if (input.status !== "INVITED") return null;
  if (!input.mayAnswer) return "Only a project manager at your company can answer project invitations.";
  if (!input.forMainCompany) return "This invitation is for another of your companies. Answer it from that company's account.";
  return null;
}
