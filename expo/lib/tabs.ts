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
  { name: "index", title: "Today", sf: { default: "house", selected: "house.fill" }, md: "home", web: "home" },
  { name: "projects", title: "Projects", sf: { default: "building.2", selected: "building.2.fill" }, md: "apartment", web: "apartment" },
  { name: "alerts", title: "Alerts", sf: { default: "bell", selected: "bell.fill" }, md: "notifications", web: "notifications" },
  {
    name: "account",
    title: "Account",
    sf: { default: "person.crop.circle", selected: "person.crop.circle.fill" },
    md: "account_circle",
    web: "account_circle",
  },
  { name: "more", title: "More", sf: { default: "ellipsis.circle", selected: "ellipsis.circle.fill" }, md: "more_horiz", web: "more_horiz" },
];
