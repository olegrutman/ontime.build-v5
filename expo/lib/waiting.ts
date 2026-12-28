import type { GetTodayOutput } from "./api.gen";

export type WaitingItem = GetTodayOutput["items"][number];
export type WaitingSection = { key: string; title: string; data: WaitingItem[] };

// The order people work in: money first, then pricing, then the field, then new work.
const GROUPS: { kind: WaitingItem["kind"]; title: string }[] = [
  { kind: "invoice", title: "Invoices to approve" },
  { kind: "order", title: "Orders to review" },
  { kind: "field_report", title: "Field Reports to review" },
  { kind: "invite", title: "Project invitations" },
];

/** Groups what is waiting under the website's own names; a kind this version doesn't know still gets listed. */
export function waitingSections(items: WaitingItem[]): WaitingSection[] {
  const sections: WaitingSection[] = GROUPS.map((group) => ({
    key: group.kind,
    title: group.title,
    data: items.filter((item) => item.kind === group.kind),
  }));
  const known = new Set<string>(GROUPS.map((group) => group.kind));
  sections.push({ key: "other", title: "Other", data: items.filter((item) => !known.has(item.kind)) });
  return sections.filter((section) => section.data.length > 0);
}

export function waitingHeadline(count: number): string {
  if (count === 0) return "Nothing is waiting on you";
  return count === 1 ? "1 item is waiting on you" : `${count} items are waiting on you`;
}

const STATUS_TITLES: Record<string, string> = {
  active: "Active",
  setup: "In setup",
  draft: "In setup",
  on_hold: "On hold",
  completed: "Completed",
  archived: "Archived",
};

/** A project status in the website's words; one this version doesn't know reads "Other". */
export function statusTitle(status: string): string {
  return STATUS_TITLES[status] ?? "Other";
}

/** Projects under their status, in the order the server sent them (running jobs first). */
export function projectSections<T extends { status: string }>(projects: T[]): { key: string; title: string; data: T[] }[] {
  const sections: { key: string; title: string; data: T[] }[] = [];
  for (const project of projects) {
    const title = statusTitle(project.status);
    const section = sections.find((entry) => entry.title === title);
    if (section) section.data.push(project);
    else sections.push({ key: title, title, data: [project] });
  }
  return sections;
}

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

/** How long ago an alert arrived, the way people say it. */
export function timeAgo(iso: string | null, now: Date = new Date()): string | null {
  if (!iso) return null;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  if (hours < 48) return "Yesterday";
  return shortDate.format(then);
}
