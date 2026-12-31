import { PERMISSION_TO_DB_COLUMN, ROLE_PERMISSIONS, type MemberPermissions, type RolePermissions } from "@/types/organization";

export type TeamPermissionKey = "can_approve_invoices" | "can_create_work_orders" | "can_create_pos" | "can_manage_team" | "can_view_financials" | "can_submit_time";

/** The six switches on a team member's page, in the order shown. */
export const PERMISSION_LABELS: Record<TeamPermissionKey, { label: string; description: string }> = {
  can_approve_invoices: { label: "Approve Invoices", description: "Can approve or reject submitted invoices" },
  can_create_work_orders: { label: "Create Change Orders", description: "Can create and manage change orders" },
  can_create_pos: { label: "Create Purchase Orders", description: "Can create and send purchase orders" },
  can_manage_team: { label: "Manage Team", description: "Can invite members and manage join requests" },
  can_view_financials: { label: "View Financials", description: "Can see financial summaries and reports" },
  can_submit_time: { label: "Submit Time", description: "Can log hours and submit time entries" },
};

export const TEAM_PERMISSION_KEYS = Object.keys(PERMISSION_LABELS) as TeamPermissionKey[];

/** What each switch starts at for a role that has no saved choices yet. */
export function getDefaultDbPerms(role: string): Record<TeamPermissionKey, boolean> {
  const roleDefaults = ROLE_PERMISSIONS[role as keyof typeof ROLE_PERMISSIONS] as RolePermissions | undefined;
  const result = {} as Record<TeamPermissionKey, boolean>;
  for (const column of TEAM_PERMISSION_KEYS) {
    const entry = Object.entries(PERMISSION_TO_DB_COLUMN).find(([, col]) => col === column);
    result[column] = roleDefaults && entry ? (roleDefaults[entry[0] as keyof RolePermissions] ?? false) : false;
  }
  return result;
}

/** A member's switches as saved, or the role's starting values when nothing is saved. */
export function memberSwitches(role: string, saved: Pick<MemberPermissions, TeamPermissionKey> | null): Record<TeamPermissionKey, boolean> {
  if (!saved) return getDefaultDbPerms(role);
  const result = {} as Record<TeamPermissionKey, boolean>;
  for (const column of TEAM_PERMISSION_KEYS) result[column] = !!saved[column];
  return result;
}

/** "Riverside Lofts +2" for a person limited to assigned projects. */
export function assignedProjectsLine(names: string[]): string {
  if (names.length === 0) return "No projects assigned";
  return names.length === 1 ? (names[0] ?? "") : `${names[0]} +${names.length - 1}`;
}
