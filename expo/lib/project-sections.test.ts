import { describe, expect, it } from "vitest";

import { sectionGroups, sectionIcon, sectionInApp, sectionNote, waitingIcon } from "./project-sections";

const item = (over: Partial<{ key: string; label: string; badge: number; opens: "overview" | "invoices" | "website"; screen: string | null; url: string }>) => ({
  key: "x",
  label: "X",
  badge: 0,
  opens: "website" as const,
  screen: null,
  url: "https://ontime.build/x",
  ...over,
});

describe("project sections", () => {
  it("leaves the Overview out of the tiles and drops groups left empty", () => {
    const groups = sectionGroups([
      { title: null, items: [item({ key: "overview", opens: "overview" })] },
      { title: "Financials", items: [item({ key: "invoices", opens: "invoices" }), item({ key: "sov", screen: "sov" })] },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.items.map((entry) => entry.key)).toEqual(["invoices", "sov"]);
  });

  it("knows which sections have a screen in the app", () => {
    expect(sectionInApp(item({ screen: "orders" }))).toBe(true);
    expect(sectionInApp(item({ opens: "invoices" }))).toBe(true);
    expect(sectionInApp(item({ screen: "schedule" }))).toBe(false);
    expect(sectionInApp(item({}))).toBe(false);
  });

  it("says how many wait, or that the section is on the website", () => {
    expect(sectionNote(item({ badge: 2, screen: "orders" }))).toBe("2 waiting");
    expect(sectionNote(item({ screen: "orders" }))).toBeNull();
    expect(sectionNote(item({}))).toBe("On the website");
  });

  it("gives every section and waiting kind a picture", () => {
    expect(sectionIcon("change-orders").android).toBe("construction");
    expect(sectionIcon("something-new").android).toBe("folder");
    expect(waitingIcon("invoice").android).toBe("receipt_long");
    expect(waitingIcon("__unknown__").android).toBe("notifications");
  });
});
