import { z } from "zod/v4";

import { ProjectMoney, ProjectNextAction } from "./home";

/** One project the signed-in person's company works on, in the words the website uses. */
export const ProjectSummary = z.object({
  id: z.uuid(),
  name: z.string(),
  // "Englewood, CO", when the project has a saved city or state.
  place: z.string().nullable(),
  // The saved status: active, setup or archived today; the phone lists any other under "Other".
  status: z.string(),
  // What kind of building work it is, for example "Custom home".
  kind: z.string().nullable(),
  // The part the person's company plays on it: General Contractor, Subcontractor, Crew or Supplier.
  role: z.string().nullable(),
  updatedAt: z.iso.datetime({ offset: true }).nullable(),
  // The project's page on the website.
  url: z.string(),
  // The project card's numbers for the person's company; null where the website shows none (a Supplier).
  money: ProjectMoney.nullable().optional(),
  nextAction: ProjectNextAction.nullable().optional(),
});

export const ProjectList = z.object({ projects: z.array(ProjectSummary) });

export const ProjectDetail = ProjectSummary.extend({
  street: z.string().nullable(),
  // Every company that has joined the project, the person's own included.
  companies: z.array(z.object({ id: z.uuid(), name: z.string(), role: z.string().nullable(), isMine: z.boolean() })),
});

// Company kinds in the words people see; codes never leave the server.
const ROLE_LABELS: Record<string, string> = {
  GC: "General Contractor",
  TC: "Subcontractor",
  FC: "Crew",
  SUPPLIER: "Supplier",
};

export function roleLabel(code: string | null | undefined): string | null {
  return code ? (ROLE_LABELS[code] ?? null) : null;
}

/** "Englewood, CO" from whichever of the two is saved. */
export function placeLabel(city: string | null | undefined, state: string | null | undefined): string | null {
  const parts = [city?.trim(), state?.trim()].filter((part): part is string => !!part);
  return parts.length ? parts.join(", ") : null;
}

/** Saved project types mix codes ("custom_home") and typed names ("Remodel / T&M"): codes become words, names stay. */
export function kindLabel(projectType: string | null | undefined): string | null {
  const value = projectType?.trim();
  if (!value) return null;
  if (!/^[a-z0-9_]+$/.test(value)) return value;
  const words = value.replace(/_mf$/, "").replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The street line of a saved address, which is either plain text or an object with a street. */
export function streetLabel(address: unknown): string | null {
  if (typeof address === "string") return address.trim() || null;
  if (address && typeof address === "object" && "street" in address) {
    const street = (address as { street?: unknown }).street;
    return typeof street === "string" && street.trim() ? street.trim() : null;
  }
  return null;
}

const STATUS_ORDER = ["active", "setup", "archived"];

/** Running jobs first, then ones still being set up, then archived; newest activity first inside each. */
export function compareProjects(
  a: { status: string; updatedAt: string | null; name: string },
  b: { status: string; updatedAt: string | null; name: string },
): number {
  const rank = (status: string) => {
    const index = STATUS_ORDER.indexOf(status);
    return index === -1 ? STATUS_ORDER.length - 1.5 : index;
  };
  return rank(a.status) - rank(b.status) || (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") || a.name.localeCompare(b.name);
}
