import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import { type Invitation, invitationBlocker, invitedRoleLabel } from "./api-schemas/invitations";
import { fullAddress } from "./api-schemas/project-overview";
import { toIso } from "./api-schemas/today";

type Db = SupabaseClient<Database>;

/** The invitation to one project for the caller's company, waiting or already answered. */
export async function loadInvitation(supabase: Db, userId: string, projectId: string): Promise<z.input<typeof Invitation>> {
  const roles = await supabase
    .from("user_org_roles")
    .select("organization_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (roles.error) throw roles.error;
  const orgIds = [...new Set(roles.data.map((row) => row.organization_id))];
  if (orgIds.length === 0) throw apiError(404, "Invitation not found");

  const [participants, project, mayAnswer] = await Promise.all([
    supabase
      .from("project_participants")
      .select("id, organization_id, role, invite_status, invited_by, invited_at")
      .eq("project_id", projectId)
      .in("organization_id", orgIds)
      .order("invited_at", { ascending: false })
      .order("id"),
    supabase.from("projects").select("id, name, address, city, state, zip, organization_id").eq("id", projectId).maybeSingle(),
    supabase.rpc("can_accept_project_invite", { _user_id: userId }),
  ]);
  if (participants.error) throw participants.error;
  if (project.error) throw project.error;
  if (mayAnswer.error) throw mayAnswer.error;
  // A waiting invitation first; otherwise the newest answer.
  const row = participants.data.find((entry) => entry.invite_status === "INVITED") ?? participants.data[0];
  if (!row) throw apiError(404, "Invitation not found");

  // The inviting company is the inviter's own, else the company that owns the project (the website's rule).
  const [inviter, companies] = await Promise.all([
    row.invited_by
      ? supabase.from("user_org_roles").select("organization_id").eq("user_id", row.invited_by).order("created_at", { ascending: true }).limit(1)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("organizations")
      .select("id, name")
      .in("id", [row.organization_id, ...(project.data?.organization_id ? [project.data.organization_id] : [])]),
  ]);
  if (companies.error) throw companies.error;
  const companyName = new Map(companies.data.map((entry) => [entry.id, entry.name]));
  let invitedBy: string | null = null;
  const inviterOrgId = inviter.error ? null : (inviter.data[0]?.organization_id ?? null);
  if (inviterOrgId && inviterOrgId !== row.organization_id) {
    const named = await supabase.from("organizations").select("name").eq("id", inviterOrgId).maybeSingle();
    invitedBy = named.error ? null : (named.data?.name ?? null);
  }
  const ownerOrgId = project.data?.organization_id ?? null;
  // A company is never shown as invited by itself (the project's own creator).
  if (!invitedBy && ownerOrgId && ownerOrgId !== row.organization_id) invitedBy = companyName.get(ownerOrgId) ?? null;

  const note = invitationBlocker({
    status: row.invite_status,
    mayAnswer: mayAnswer.data === true,
    forMainCompany: row.organization_id === orgIds[0],
  });
  return {
    projectId,
    projectName: project.data?.name ?? "Project",
    address: project.data ? fullAddress(project.data.address, project.data.city, project.data.state, project.data.zip) : null,
    invitedBy,
    role: invitedRoleLabel(row.role),
    company: companyName.get(row.organization_id) ?? null,
    invitedAt: toIso(row.invited_at),
    status: row.invite_status,
    canDecide: row.invite_status === "INVITED" && note === null,
    note,
  };
}

/** The website step's refusals, in words for the person answering. */
export function invitationRefusal(error: { code?: string; message?: string }): unknown {
  const message = error.message ?? "";
  if (/No matching team invite|could not be accepted/i.test(message)) {
    return apiError(409, "This invitation is no longer open. Pull down to refresh and see where it stands.");
  }
  if (/Only authorized roles/i.test(message)) return apiError(403, "Only a project manager at your company can answer project invitations.");
  if (error.code === "42501") return apiError(403, "Your account isn't allowed to do this.");
  if (error.code === "P0001" && message) return apiError(409, message);
  return error;
}
