import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type { Reminders } from "./api-schemas/reminders";
import { myCompany } from "./phone-company.server";

type Db = SupabaseClient<Database>;

/** The person's own open reminders, soonest first, and the active projects one can be tied to. */
export async function loadReminders(db: Db, userId: string): Promise<z.input<typeof Reminders>> {
  const [reminders, projects, company] = await Promise.all([
    db.from("reminders").select("id, title, due_date, projects:project_id (name)").eq("user_id", userId).eq("completed", false).order("due_date", { ascending: true }).order("id").limit(200),
    db.from("projects").select("id, name").eq("status", "active").order("name").limit(500),
    myCompany(db, userId),
  ]);
  if (reminders.error) throw reminders.error;
  if (projects.error) throw projects.error;
  return {
    reminders: reminders.data.map((row) => ({ id: row.id, title: row.title, dueAt: new Date(row.due_date).toISOString(), project: (row.projects as unknown as { name: string } | null)?.name ?? null })),
    projects: projects.data,
    canAdd: !!company,
  };
}
