import type { useRouter } from "expo-router";
import type { AndroidSymbol, SFSymbol } from "expo-symbols";

import type { OverviewMenu } from "./project-overview";
import type { WaitingItem } from "./waiting";

export type SectionItem = OverviewMenu[number]["items"][number];
type Router = ReturnType<typeof useRouter>;
type Icon = { sf: SFSymbol; android: AndroidSymbol };

const icon = (sf: string, android: string): Icon => ({ sf: sf as SFSymbol, android: android as AndroidSymbol });

// One picture per project section, the same wherever the section is named.
const SECTION_ICONS: Record<string, Icon> = {
  "change-orders": icon("hammer", "construction"),
  "purchase-orders": icon("shippingbox", "inventory_2"),
  "daily-reports": icon("list.clipboard", "assignment"),
  invoices: icon("doc.text", "receipt_long"),
  sov: icon("tablecells", "table_chart"),
  rfis: icon("questionmark.bubble", "help"),
  returns: icon("arrow.uturn.backward", "undo"),
  team: icon("person.2", "group"),
  setup: icon("info.circle", "info"),
  reports: icon("chart.bar", "bar_chart"),
  estimates: icon("doc.plaintext", "request_quote"),
  schedule: icon("calendar", "calendar_today"),
  "crew-tracker": icon("person.3", "groups"),
  backcharges: icon("arrow.left.arrow.right", "swap_horiz"),
  "payment-apps": icon("creditcard", "credit_card"),
  settings: icon("gearshape", "settings"),
};
const FALLBACK = icon("folder", "folder");

export function sectionIcon(key: string): Icon {
  return SECTION_ICONS[key] ?? FALLBACK;
}

const WAITING_ICONS: Record<string, Icon> = {
  invoice: SECTION_ICONS.invoices!,
  order: SECTION_ICONS["change-orders"]!,
  field_report: SECTION_ICONS["daily-reports"]!,
  invite: icon("person.badge.plus", "person_add"),
};

export function waitingIcon(kind: WaitingItem["kind"]): Icon {
  return WAITING_ICONS[kind] ?? icon("bell", "notifications");
}

const IN_APP = new Set(["orders", "purchase-orders", "field-reports", "reports", "rfis", "team", "project-info", "sov", "returns"]);

/** Whether a project section has a screen in the app; the rest open the Ontime website. */
export function sectionInApp(item: Pick<SectionItem, "opens" | "screen">): boolean {
  return item.opens === "overview" || item.opens === "invoices" || (item.screen != null && IN_APP.has(item.screen));
}

/** Opens a project section's screen in the app. Returns false when the section has none, so the caller opens the website. */
export function openSection(router: Router, projectId: string, item: Pick<SectionItem, "opens" | "screen">): boolean {
  const params = { projectId };
  if (item.opens === "invoices") router.push({ pathname: "/invoices/[projectId]", params });
  else if (item.screen === "orders") router.push({ pathname: "/orders/[projectId]", params });
  else if (item.screen === "purchase-orders") router.push({ pathname: "/purchase-orders/[projectId]", params });
  else if (item.screen === "field-reports") router.push({ pathname: "/field-reports/[projectId]", params });
  else if (item.screen === "reports") router.push({ pathname: "/reports/[projectId]", params });
  else if (item.screen === "rfis") router.push({ pathname: "/rfis/[projectId]", params });
  else if (item.screen === "team") router.push({ pathname: "/team/[projectId]", params });
  else if (item.screen === "project-info") router.push({ pathname: "/project-info/[projectId]", params });
  else if (item.screen === "returns") router.push({ pathname: "/returns/[projectId]", params });
  else if (item.screen === "sov") router.push({ pathname: "/sov/[projectId]", params });
  else return false;
  return true;
}

/** The sections shown as tiles on a project's own screen: everything in its menu except the screen itself. */
export function sectionGroups(menu: OverviewMenu): OverviewMenu {
  return menu
    .map((group) => ({ ...group, items: group.items.filter((item) => item.opens !== "overview") }))
    .filter((group) => group.items.length > 0);
}

/** "2 waiting" under a tile; nothing when the section is quiet. */
export function sectionNote(item: Pick<SectionItem, "badge" | "opens" | "screen">): string | null {
  if (item.badge > 0) return `${item.badge} waiting`;
  return sectionInApp(item) ? null : "On the website";
}
