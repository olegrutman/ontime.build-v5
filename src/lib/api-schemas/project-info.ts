import { z } from "zod/v4";

import { isInfoCreator, ownInfoContracts, type InfoContract } from "../projectInfoAccess";
import {
  formatInfoValue,
  INFO_FEATURES,
  infoApprovalFields,
  infoBuildingFields,
  infoCompleteness,
  infoContractLabel,
  infoDetailFields,
  infoFinancialFields,
  type InfoField,
  infoLocation,
  infoMoney,
  infoStats,
  infoSubtitle,
  infoTags,
} from "../projectInfoView";
import { canInviteToProject, materialsLine, teamMemberOrgType, teamSubtitle } from "../projectTeamView";

const InfoRow = z.object({ label: z.string(), value: z.string() });

/** One card of the website's Project Information page, already worded. */
const InfoCard = z.object({
  title: z.string(),
  // "9/11 filled", "1 of 12 included", "2 agreements", "3 members".
  count: z.string(),
  // The fields that have a value.
  rows: z.array(InfoRow),
  // Fields with nothing saved yet, shown on request.
  missing: z.array(z.string()),
  // Building features, each included or not.
  chips: z.array(z.object({ label: z.string(), on: z.boolean() })),
  // Said in place of rows when the card has none.
  empty: z.string().nullable(),
  note: z.string().nullable(),
});

/** Project Info as the website's page reads: the navy header, then its cards in the same order. */
export const ProjectInfo = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  location: z.string(),
  // The header's marks; the status one is the strong one.
  tags: z.array(z.object({ label: z.string(), isStatus: z.boolean() })),
  // The six header figures; mono ones are numbers.
  stats: z.array(z.object({ label: z.string(), value: z.string(), mono: z.boolean() })),
  // "Project creator", or that the page is read-only for everyone else.
  subtitle: z.string(),
  cards: z.array(InfoCard),
  url: z.string(),
});

export const ProjectTeam = z.object({
  project: z.object({ id: z.uuid(), name: z.string() }),
  // "3 members" or "2/3 accepted".
  subtitle: z.string(),
  members: z.array(
    z.object({
      id: z.uuid(),
      // General Contractor, Subcontractor, Crew or Supplier.
      role: z.string(),
      name: z.string(),
      // Still waiting for an answer to the invitation.
      invited: z.boolean(),
      carriesMaterials: z.boolean(),
      canResend: z.boolean(),
    }),
  ),
  // "Materials: General Contractor", when an agreement says who provides them.
  materials: z.string().nullable(),
  supplier: z.string().nullable(),
  url: z.string(),
});

export const ProjectIdInput = z.object({ id: z.uuid() });
export const ResendInviteInput = z.object({ id: z.uuid(), memberId: z.uuid() });

export interface InfoContractRow extends InfoContract {
  retainage_percent: number | null;
  from_org?: { name?: string | null } | null;
  to_org?: { name?: string | null } | null;
}

const card = (title: string, count: string, extra: Partial<z.input<typeof InfoCard>> = {}): z.input<typeof InfoCard> => ({ title, count, rows: [], missing: [], chips: [], empty: null, note: null, ...extra });
function fieldCard(title: string, fields: InfoField[]): z.input<typeof InfoCard> {
  const filled = fields.filter((field) => field.filled);
  return card(title, `${filled.length}/${fields.length} filled`, {
    rows: filled.map((field) => ({ label: field.label, value: formatInfoValue(field.value, field.type, field.options) })),
    missing: fields.filter((field) => !field.filled).map((field) => field.label),
    empty: filled.length ? null : "Nothing entered yet.",
  });
}

/**
 * The website's Project Information page for one company. Only that company's own agreements are listed and
 * counted, so another company's contract value never leaves the server.
 */
export function projectInfoView(data: {
  project: Record<string, unknown>;
  scope: Record<string, unknown> | null;
  contracts: InfoContractRow[];
  team: { invited_org_name: string | null; role: string | null; status: string | null }[];
  orgId: string | undefined;
  orgType: string | undefined;
  userId: string;
}): Pick<z.input<typeof ProjectInfo>, "location" | "tags" | "stats" | "subtitle" | "cards"> {
  const src = { project: data.project, scope: data.scope };
  const isGC = data.orgType === "GC";
  const own = ownInfoContracts(data.contracts, data.orgId);
  const details = infoDetailFields(src);
  const building = infoBuildingFields(src);
  const financial = infoFinancialFields(src, isGC);
  const approvals = infoApprovalFields(src);
  const completeness = infoCompleteness([...details, ...building, ...financial, ...(isGC ? approvals : [])]);
  const included = INFO_FEATURES.filter((feature) => !!data.scope?.[feature.key]).length;
  const status = String(data.project["status"] ?? "");
  // The page is the creator's to manage; while a project is still being set up the website shows its setup steps instead.
  const active = !data.project["setup_completion_required"] && status !== "setup" && status !== "draft";
  const canEdit = isInfoCreator(data.project["created_by"] as string | null, data.userId) || !active;

  return {
    location: infoLocation(src) || "No address yet",
    tags: infoTags(src),
    stats: infoStats(src, { contracts: own, orgId: data.orgId, orgType: data.orgType, teamCount: data.team.length, completeness }).map((stat) => ({ label: stat.label, value: stat.value, mono: !!stat.mono })),
    subtitle: infoSubtitle(canEdit),
    cards: [
      fieldCard("Project Details", details),
      fieldCard("Financial Settings", financial),
      fieldCard("Building Info", building),
      card("Building Features", `${included} of ${INFO_FEATURES.length} included`, {
        chips: INFO_FEATURES.map((feature) => ({ label: feature.label, on: !!data.scope?.[feature.key] })),
        rows: [{ label: "Fascia/Soffit Material", value: formatInfoValue(data.scope?.["fascia_soffit_material"], "text") }],
      }),
      card("Contracts", `${own.length} agreements`, {
        rows: own.flatMap((contract) => [
          { label: infoContractLabel(contract), value: infoMoney(contract.contract_sum) },
          { label: "Retainage", value: formatInfoValue(contract.retainage_percent, "percent") },
        ]),
        empty: own.length ? null : "No agreements recorded for your company.",
      }),
      ...(isGC ? [fieldCard("Approvals & Compliance", approvals)] : []),
      ...(data.team.length
        ? [
            card("Team", `${data.team.length} members`, {
              rows: data.team.map((member) => ({ label: member.invited_org_name || "—", value: [member.role || "Member", member.status].filter(Boolean).join(" · ") })),
              note: "Manage team members from the Team section.",
            }),
          ]
        : []),
    ],
  };
}


/** The website's Team card as rows; only a General Contractor or Subcontractor resends an unanswered invitation. */
export function projectTeamView(
  team: { id: string; role: string; invited_org_name: string | null; status: string }[],
  materialResp: string | null,
  supplier: string | null,
  viewerOrgType: string | null | undefined,
): Pick<z.input<typeof ProjectTeam>, "subtitle" | "members" | "materials" | "supplier"> {
  const canInvite = canInviteToProject(viewerOrgType);
  return {
    subtitle: teamSubtitle(team),
    members: team.map((member) => ({
      id: member.id,
      role: member.role,
      name: member.invited_org_name || "Unknown",
      invited: member.status === "Invited",
      carriesMaterials: !!materialResp && materialResp === teamMemberOrgType(member.role),
      canResend: canInvite && member.status === "Invited",
    })),
    materials: materialsLine(materialResp),
    supplier,
  };
}
