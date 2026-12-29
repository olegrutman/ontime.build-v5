import type { Overview, OverviewAttention } from "./project-overview";
import type { WaitingItem } from "./waiting";

const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** The three figures under the bar, as drawn: margin, unbilled, owed to you. Older data without billing keeps its own three. */
export function bandStats(hero: Overview["hero"]): { label: string; value: string }[] {
  if (!hero) return [];
  if (!hero.billing) return hero.stats.map((stat) => ({ label: stat.label, value: stat.value }));
  return [
    { label: "Margin", value: hero.marginPct == null ? "—" : `${hero.marginPct}%` },
    { label: "Unbilled", value: whole.format(hero.billing.unbilled) },
    { label: "Owed to you", value: whole.format(hero.billing.owed) },
  ];
}

export interface ProjectBanner {
  key: string;
  text: string;
  /** The waiting items the strip stands for; empty for a flag. */
  items: WaitingItem[];
  flag: OverviewAttention | null;
}

const NAMES: Record<string, [string, string]> = {
  invoice: ["invoice is", "invoices are"],
  field_report: ["Field Report is", "Field Reports are"],
  invite: ["invitation is", "invitations are"],
};

/** The amber strips under the band: one per kind of thing waiting on the company ("2 change orders are waiting on you"), then the project's own flags. */
export function projectBanners(waiting: WaitingItem[], flags: OverviewAttention[], workOrders: boolean): ProjectBanner[] {
  const banners: ProjectBanner[] = [];
  for (const kind of ["order", "invoice", "field_report", "invite"] as const) {
    const items = waiting.filter((item) => item.kind === kind);
    if (items.length === 0) continue;
    const [one, many] = kind === "order" ? (workOrders ? ["work order is", "work orders are"] : ["change order is", "change orders are"]) : NAMES[kind]!;
    banners.push({ key: `waiting:${kind}`, text: `${items.length} ${items.length === 1 ? one : many} waiting on you`, items, flag: null });
  }
  const other = waiting.filter((item) => !["order", "invoice", "field_report", "invite"].includes(item.kind));
  if (other.length) banners.push({ key: "waiting:other", text: `${other.length} more ${other.length === 1 ? "item is" : "items are"} waiting on you`, items: other, flag: null });
  flags.forEach((flag, index) => banners.push({ key: `flag:${flag.key}:${index}`, text: [flag.title, flag.value].filter(Boolean).join(" · "), items: [], flag }));
  return banners;
}
