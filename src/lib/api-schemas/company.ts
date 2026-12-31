import { z } from "zod/v4";

const Permission = z.object({ key: z.string(), label: z.string(), description: z.string(), value: z.boolean() });

const Member = z.object({
  /** The membership's id; every change to this person names it. */
  id: z.uuid(),
  userId: z.uuid(),
  name: z.string(),
  email: z.string(),
  jobTitle: z.string().nullable(),
  role: z.string(),
  roleLabel: z.string(),
  /** "Owner", "Admin" or nothing. */
  mark: z.string().nullable(),
  isSelf: z.boolean(),
  /** Admins and the owner always see every project. */
  seesEverything: z.boolean(),
  scope: z.enum(["org", "assigned"]),
  /** "Riverside Lofts +2" for a person limited to assigned projects. */
  projectsLine: z.string().nullable(),
  assignedProjectIds: z.array(z.uuid()),
  permissions: z.array(Permission),
  /** The caller may change this person (an admin looking at someone else). */
  canEdit: z.boolean(),
  /** The caller may change this person's role from the list. */
  canChangeRole: z.boolean(),
});

export const CompanyTeam = z.object({
  company: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  canManage: z.boolean(),
  isAdmin: z.boolean(),
  allowJoinRequests: z.boolean(),
  joinRequests: z.array(z.object({ id: z.uuid(), name: z.string(), detail: z.string() })),
  members: z.array(Member),
  invites: z.array(z.object({ id: z.uuid(), email: z.string(), detail: z.string() })),
  roles: z.array(z.object({ value: z.string(), label: z.string() })),
  jobTitles: z.array(z.string()),
  /** Projects a person can be assigned to, with how many people are on each. */
  projects: z.array(z.object({ id: z.uuid(), name: z.string(), people: z.number().int() })),
});

export const InviteMemberInput = z.object({ email: z.string().trim().toLowerCase().pipe(z.email().max(255)), role: z.string().max(20).optional() });
export const TeamIdInput = z.object({ id: z.uuid() });
export const JoinDecisionInput = z.object({ id: z.uuid(), approve: z.boolean() });
export const JoinSettingInput = z.object({ allow: z.boolean() });
export const MemberProjectInput = z.object({ id: z.uuid(), projectId: z.uuid(), active: z.boolean() });
export const UpdateMemberInput = z.object({
  id: z.uuid(),
  role: z.string().max(20).optional(),
  jobTitle: z.string().trim().min(1).max(80).optional(),
  scope: z.enum(["org", "assigned"]).optional(),
  permissions: z.record(z.string(), z.boolean()).optional(),
});

const PartnerRow = z.object({ key: z.string(), name: z.string(), tag: z.string().nullable(), detail: z.string().nullable(), last: z.string().nullable(), projects: z.string(), search: z.string() });
const PartnerGroup = z.object({ label: z.string(), rows: z.array(PartnerRow) });
export const Partners = z.object({ companies: z.array(PartnerGroup), people: z.array(PartnerGroup) });
