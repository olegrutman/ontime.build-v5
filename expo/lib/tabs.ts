import type { AndroidSymbol, SFSymbol } from "expo-symbols";

export interface AppTab {
  /** The route file under app/(tabs). */
  name: string;
  /** Where the tab lives, for screens outside the tab layout that draw the same bar. */
  href: "/" | "/projects" | "/alerts" | "/more";
  title: string;
  sf: SFSymbol;
  md: AndroidSymbol;
}

/**
 * The bottom bar as drawn: Today, Projects, the amber create button, Alerts, More. The bar maps over this list with
 * the create button after the second tab. Account is a tab route without a slot in the bar; Today's initials open it.
 */
export const tabs: AppTab[] = [
  { name: "index", href: "/", title: "Today", sf: "house", md: "home" },
  { name: "projects", href: "/projects", title: "Projects", sf: "folder", md: "folder" },
  { name: "alerts", href: "/alerts", title: "Alerts", sf: "bell", md: "notifications" },
  { name: "more", href: "/more", title: "More", sf: "line.3.horizontal", md: "menu" },
];

/** How many tabs sit left of the create button. */
export const TABS_BEFORE_CREATE = 2;
