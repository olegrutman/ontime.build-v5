import type { ListProjectsOutput } from "./api.gen";

export type ProjectCard = ListProjectsOutput["projects"][number];
export type StatusFilter = "active" | "setup" | "on_hold" | "completed" | "archived" | "all";

/** The website's project tabs, in its order. */
export const STATUS_FILTERS: { key: StatusFilter; title: string }[] = [
  { key: "active", title: "Active" },
  { key: "setup", title: "Setup" },
  { key: "on_hold", title: "On hold" },
  { key: "completed", title: "Completed" },
  { key: "archived", title: "Archived" },
  { key: "all", title: "All" },
];

/** A project still being drafted counts as in setup, as on the website. */
export function matchesStatus(status: string, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  if (filter === "setup") return status === "setup" || status === "draft";
  return status === filter;
}

export function statusCount(projects: { status: string }[], filter: StatusFilter): number {
  return projects.filter((project) => matchesStatus(project.status, filter)).length;
}

/** Projects under one status whose name or place contains what the person typed, in any letter case. */
export function filterProjects<T extends { name: string; place: string | null; status: string }>(
  projects: T[],
  filter: StatusFilter,
  query: string,
): T[] {
  const words = query.trim().toLowerCase();
  return projects.filter(
    (project) =>
      matchesStatus(project.status, filter) &&
      (!words || project.name.toLowerCase().includes(words) || (project.place ?? "").toLowerCase().includes(words)),
  );
}

/** The tab a person lands on: running jobs, or everything when none is running. */
export function startingFilter(projects: { status: string }[]): StatusFilter {
  return statusCount(projects, "active") > 0 ? "active" : "all";
}

const STATUS_PILLS: Record<string, string> = {
  active: "Active",
  setup: "Setup",
  draft: "Setup",
  on_hold: "On Hold",
  completed: "Done",
  archived: "Archived",
};

export function statusPill(status: string): string {
  return STATUS_PILLS[status] ?? "Other";
}

export type Tone = "green" | "amber" | "red" | "neutral";

/** A health value this version doesn't know reads as neutral rather than as good or bad news. */
export function healthTone(health: string): Tone {
  return health === "green" || health === "amber" || health === "red" ? health : "neutral";
}

export function greeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
