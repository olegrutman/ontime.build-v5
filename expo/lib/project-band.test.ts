import { describe, expect, it } from "bun:test";

import { bandStats, projectBanners } from "./project-band";
import type { WaitingItem } from "./waiting";

const item = (kind: WaitingItem["kind"], id: string): WaitingItem => ({ id, kind, title: "", projectId: "p", projectName: "P", fromCompany: null, amount: null, since: null, url: "" });

describe("the project band and strips", () => {
  it("shows margin, unbilled and owed when billing is known", () => {
    const hero = { health: "green", healthLabel: "", margin: 1, marginPct: 28, summary: "", field: null, stats: [], billing: { billed: 155000, contract: 250000, pct: 62, unbilled: 18200, owed: 22400 } } as never;
    expect(bandStats(hero)).toEqual([{ label: "Margin", value: "28%" }, { label: "Unbilled", value: "$18,200" }, { label: "Owed to you", value: "$22,400" }]);
  });

  it("keeps the older three figures when billing was not sent", () => {
    const hero = { health: "green", healthLabel: "", margin: 1, marginPct: 28, summary: "", field: null, stats: [{ label: "Cash Position", value: "$1", tone: "pos" }] } as never;
    expect(bandStats(hero)).toEqual([{ label: "Cash Position", value: "$1" }]);
    expect(bandStats(null)).toEqual([]);
  });

  it("words one strip per kind of waiting item", () => {
    const strips = projectBanners([item("order", "1"), item("order", "2"), item("invoice", "3")], [], false);
    expect(strips.map((strip) => strip.text)).toEqual(["2 change orders are waiting on you", "1 invoice is waiting on you"]);
    expect(projectBanners([item("order", "1")], [], true)[0]?.text).toBe("1 work order is waiting on you");
  });
});
