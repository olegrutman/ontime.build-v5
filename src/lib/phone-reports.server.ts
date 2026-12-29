import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import { finishingCostsProblem, reportView, type Report, type ReportInput } from "@/lib/api-schemas/reports";
import { currentCompany } from "@/lib/phone-home.server";
import { loadYearlyReport } from "@/lib/yearlyReportData";
import { validReportRange } from "@/lib/yearlyReporting";
import { REPORT_PERIOD_PROBLEM } from "@/lib/yearlyReportView";

type Db = SupabaseClient<Database>;

async function company(db: Db, userId: string) {
  const { org } = await currentCompany(db, userId);
  if (!org) throw apiError(404, "No company on this account");
  return org;
}

/** The website's report, read as the caller: the report's own checks decide access, and a refusal for financials becomes the access notice. */
export async function loadReport(db: Db, userId: string, input: z.infer<typeof ReportInput>): Promise<z.input<typeof Report>> {
  if (!validReportRange(input.start, input.end)) throw apiError(400, REPORT_PERIOD_PROBLEM);
  const org = await company(db, userId);
  const opts = { company: org.name, start: input.start, end: input.end, cash: input.basis === "cash", pending: input.pending, projectId: input.projectId };
  try {
    return reportView(await loadYearlyReport(db, org.id, input.start, input.end, input.projectId), opts);
  } catch (error) {
    const refused = error as { code?: string; message?: string };
    if (refused.code === "42501" && /financial reporting access/i.test(refused.message ?? "")) return reportView(null, opts);
    if (refused.code === "42501") throw apiError(404, "Project not found");
    throw error;
  }
}

/** Saves the company's own finishing-cost number for a project, exactly as the website's editor does. */
export async function saveFinishingCosts(db: Db, userId: string, input: { projectId: string; end: string; cost: string; pendingCost?: string | undefined }) {
  const problem = finishingCostsProblem(input.cost, input.pendingCost);
  if (problem) throw apiError(400, problem);
  if (!validReportRange(input.end, input.end)) throw apiError(400, REPORT_PERIOD_PROBLEM);
  const org = await company(db, userId);
  const { error } = await db.from("report_remaining_cost_estimates").upsert({
    organization_id: org.id,
    project_id: input.projectId,
    as_of_date: input.end,
    remaining_cost: Number(input.cost),
    pending_cost: input.pendingCost ? Number(input.pendingCost) : null,
  });
  if (error) throw error;
  return { saved: true };
}

/** Removes the company's saved number, so the calculation is used again. */
export async function removeFinishingCosts(db: Db, userId: string, projectId: string) {
  const org = await company(db, userId);
  const { error } = await db.from("report_remaining_cost_estimates").delete().eq("organization_id", org.id).eq("project_id", projectId);
  if (error) throw error;
  return { saved: true };
}
