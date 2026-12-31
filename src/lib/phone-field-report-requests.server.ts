import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { type RequestHistory, type RequestSetup, historyText, requestSetup } from "./api-schemas/field-report-requests";
import { mountainDow, type RequestOption, type RequestRule } from "./fieldReportRequests";

type Db = SupabaseClient<Database>;

/** Both request lists and who may be asked, read through the website's own database functions. */
export async function loadRequestSetup(db: Db): Promise<z.input<typeof RequestSetup>> {
  const [rules, options] = await Promise.all([db.rpc("list_field_report_request_rules"), db.rpc("field_report_request_options")]);
  if (rules.error) throw rules.error;
  if (options.error) throw options.error;
  return requestSetup((rules.data ?? []) as unknown as RequestRule[], (options.data ?? []) as unknown as RequestOption[], mountainDow());
}

/** What was sent and received, newest first. */
export async function loadRequestHistory(db: Db): Promise<z.input<typeof RequestHistory>> {
  const history = await db.rpc("list_field_report_request_history");
  if (history.error) throw history.error;
  return {
    rows: (history.data ?? []).map((row) => ({
      id: row.id,
      company: row.direction === "sent" ? row.target_org_name : row.org_name,
      project: row.project_name,
      text: historyText(row),
      sentAt: new Date(row.sent_at).toISOString(),
    })),
  };
}
