import type { AndroidSymbol, SFSymbol } from "expo-symbols";

export interface AppTab {
  /** The route file under app/(tabs). */
  name: string;
  title: string;
  sf: { default: SFSymbol; selected: SFSymbol };
  md: AndroidSymbol;
  web: AndroidSymbol;
}

/** The app's main sections, in thumb order. Both tab layouts map over this list, so Quick view cannot drift from the phones. */
export const tabs: AppTab[] = [
  { name: "index", title: "Today", sf: { default: "checklist", selected: "checklist" }, md: "checklist", web: "checklist" },
  { name: "projects", title: "Projects", sf: { default: "building.2", selected: "building.2.fill" }, md: "apartment", web: "apartment" },
  { name: "alerts", title: "Alerts", sf: { default: "bell", selected: "bell.fill" }, md: "notifications", web: "notifications" },
  {
    name: "account",
    title: "Account",
    sf: { default: "person.crop.circle", selected: "person.crop.circle.fill" },
    md: "account_circle",
    web: "account_circle",
  },
];
