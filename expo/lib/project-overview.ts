import type { GetProjectOverviewOutput } from "./api.gen";
import type { Tone } from "./projects-view";
import type { WaitingItem } from "./waiting";

export type Overview = GetProjectOverviewOutput;
export type OverviewAttention = Overview["attention"][number];
export type OverviewCard = Overview["cards"][number];
export type OverviewMenu = Overview["menu"];

// A flag the list above it already spells out row by row is not said twice.
const COVERED_BY: Record<string, string> = { "payables-pending": "invoice", "field-review": "field_report" };

/** The project's flags, without the ones the Waiting on you rows already list one by one. */
export function attentionToShow(attention: OverviewAttention[], waiting: WaitingItem[]): OverviewAttention[] {
  const kinds = new Set<string>(waiting.map((item) => item.kind));
  return attention.filter((flag) => {
    const covering = COVERED_BY[flag.key];
    return !covering || !kinds.has(covering);
  });
}

/** How many things wait across the whole project menu, for the menu button. */
export function menuBadgeTotal(menu: OverviewMenu): number {
  return menu.reduce((total, group) => total + group.items.reduce((sum, item) => sum + item.badge, 0), 0);
}

const HEADER_HEALTH: Record<string, { label: string; tone: Tone }> = {
  healthy: { label: "Healthy", tone: "green" },
  watch: { label: "Watch", tone: "amber" },
  at_risk: { label: "At Risk", tone: "red" },
};

/** The mark beside an active project's name; a value this version doesn't know shows no mark. */
export function headerHealth(value: string | null): { label: string; tone: Tone } | null {
  return value ? (HEADER_HEALTH[value] ?? null) : null;
}

/** "Active", "On hold": the saved status in words, as the website's header prints it. */
export function statusWords(status: string): string {
  const words = status.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// The menu sheet opens at once with what the Overview already loaded.
const menus = new Map<string, { name: string; menu: OverviewMenu }>();

export function rememberMenu(projectId: string, name: string, menu: OverviewMenu) {
  menus.set(projectId, { name, menu });
}

export function recallMenu(projectId: string) {
  return menus.get(projectId) ?? null;
}
