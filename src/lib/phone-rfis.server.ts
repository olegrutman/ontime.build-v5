import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import { type CreateRfiInput, type ProjectRfis, type RfiDetail, rfiDueProblem, rfiFilters, rfiRow, toIso } from "./api-schemas/rfis";
import { joinedCompanies, myCompanies } from "./phone-project.server";
import { isRFIBlocking, RFI_URGENCIES, rfiRights } from "./rfiView";

type Db = SupabaseClient<Database>;

const COLUMNS = "id, project_id, rfi_number, title, question, status, urgency, submitted_by_org_id, submitted_to_org_id, asked_at, answer, answered_at, due_date";

async function companyNames(db: Db, ids: (string | null)[]): Promise<(id: string | null) => string | null> {
  const wanted = [...new Set(ids.filter((id): id is string => !!id))];
  const companies = wanted.length ? await db.from("organizations").select("id, name").in("id", wanted) : { data: [], error: null };
  if (companies.error) throw companies.error;
  const names = new Map(companies.data.map((row) => [row.id, row.name]));
  return (id) => (id ? (names.get(id) ?? null) : null);
}

async function projectName(db: Db, projectId: string): Promise<string> {
  const project = await db.from("projects").select("id, name").eq("id", projectId).maybeSingle();
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  return project.data.name;
}

/** The person's company on the project (their oldest membership that has joined it) and the companies it can ask. */
async function askingSides(db: Db, userId: string, projectId: string) {
  const { orgs, orgIds } = await myCompanies(db, userId);
  const joined = await joinedCompanies(db, projectId, new Set(orgIds));
  const sender = orgs.find((org) => joined.some((company) => company.id === org.id)) ?? null;
  return { orgIds, sender, recipients: sender ? joined.filter((company) => company.id !== sender.id).map((company) => ({ id: company.id, name: company.name })) : [] };
}

/** A project's RFIs, newest first, as the website's list shows them. */
export async function loadProjectRfis(db: Db, userId: string, projectId: string, site: string): Promise<z.input<typeof ProjectRfis>> {
  const [name, sides] = await Promise.all([projectName(db, projectId), askingSides(db, userId, projectId)]);
  const rows = [];
  for (let start = 0; ; start += 1000) {
    const page = await db.from("rfis").select(COLUMNS).eq("project_id", projectId).order("created_at", { ascending: false }).order("id").range(start, start + 999);
    if (page.error) throw page.error;
    rows.push(...page.data);
    if (page.data.length < 1000) break;
  }
  const company = await companyNames(db, rows.flatMap((row) => [row.submitted_by_org_id, row.submitted_to_org_id]));
  return {
    project: { id: projectId, name },
    rfis: rows.map((row) => rfiRow(row, sides.orgIds, company)),
    filters: rfiFilters(rows),
    canCreate: !!sides.sender,
    recipients: sides.recipients,
    urgencies: RFI_URGENCIES.map((urgency) => ({ value: urgency.value, label: urgency.label })),
    url: `${site}/project/${projectId}/rfis`,
  };
}

/** One RFI with its answer, the orders it holds up and what this person may do with it. */
export async function loadRfi(db: Db, userId: string, id: string, site: string): Promise<z.input<typeof RfiDetail>> {
  const [rfi, { orgIds }] = await Promise.all([db.from("rfis").select(COLUMNS).eq("id", id).maybeSingle(), myCompanies(db, userId)]);
  if (rfi.error) throw rfi.error;
  const row = rfi.data;
  if (!row) throw apiError(404, "RFI not found");
  const [name, company, blocked] = await Promise.all([
    projectName(db, row.project_id),
    companyNames(db, [row.submitted_by_org_id, row.submitted_to_org_id]),
    isRFIBlocking(row.status)
      ? db.from("change_orders").select("id, co_number, title").eq("blocked_by_rfi_id", row.id).order("co_number").order("id")
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (blocked.error) throw blocked.error;
  return {
    ...rfiRow(row, orgIds, company),
    projectId: row.project_id,
    projectName: name,
    urgency: row.urgency,
    askedAt: toIso(row.asked_at),
    answer: row.answer?.trim() ? row.answer : null,
    answeredAt: toIso(row.answered_at),
    blockedOrders: blocked.data.map((order) => ({ id: order.id, number: order.co_number ?? "", title: order.title ?? "" })),
    actions: rfiRights(row, orgIds),
    url: `${site}/project/${row.project_id}/rfis/${row.id}`,
  };
}

/** Asks a question of another company on the project; the database numbers it. */
export async function createRfi(db: Db, userId: string, input: z.infer<typeof CreateRfiInput>): Promise<string> {
  await projectName(db, input.id);
  const sides = await askingSides(db, userId, input.id);
  if (!sides.sender) throw apiError(403, "Your company hasn't joined this project, so it can't send an RFI here.");
  if (!sides.recipients.some((company) => company.id === input.toCompanyId)) throw apiError(400, "Choose a company on this project to send the RFI to.");
  const due = rfiDueProblem(input.dueDate);
  if (due) throw apiError(400, due);
  const created = await db
    .from("rfis")
    .insert({
      project_id: input.id,
      title: input.title,
      question: input.question,
      urgency: input.urgency,
      submitted_by_user_id: userId,
      submitted_by_org_id: sides.sender.id,
      submitted_to_org_id: input.toCompanyId,
      due_date: input.dueDate || null,
      // The database's numbering replaces this.
      rfi_number: "TMP",
    })
    .select("id")
    .single();
  if (created.error) throw created.error;
  return created.data.id;
}
