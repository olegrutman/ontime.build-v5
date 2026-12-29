import { describe, expect, it } from "bun:test";

import { initialsOf, moneyTiles, needCard } from "./today-view";

describe("Today as drawn", () => {
  it("makes initials from a full name", () => {
    expect(initialsOf("Oleg Rutman")).toBe("OR");
    expect(initialsOf("oleg")).toBe("O");
    expect(initialsOf(null)).toBe("•");
  });

  it("words an order card with Open and Approve and keeps its number on the line below", () => {
    const card = needCard({ kind: "order", title: "CO-5CH-0024", projectName: "5 Cherry Hills Park", fromCompany: "Pacifico Builders" });
    expect(card).toMatchObject({ title: "Approve change order", primary: "Approve", second: "Open" });
    expect(card.detail).toBe("CO-5CH-0024 · 5 Cherry Hills Park · Pacifico Builders");
    expect(needCard({ kind: "order", title: "WO-KNO-0001", projectName: "Knowles", fromCompany: null }).title).toBe("Approve work order");
  });

  it("words an invoice card with Later and Review", () => {
    const card = needCard({ kind: "invoice", title: "Invoice 219-W03", projectName: "2195 Cherryville Rd", fromCompany: "Pacifico Builders" });
    expect(card).toMatchObject({ title: "Review invoice 219-W03", primary: "Review", second: "Later", tone: "good" });
  });

  it("builds the three money tiles, adding unbilled across running projects", () => {
    const ledger = [
      { title: "Cash flow", footer: "", rows: [
        { label: "Owed to you", amount: 48200, signed: false, tone: "neutral" as const, emphasis: false },
        { label: "You owe", amount: 0, signed: false, tone: "muted" as const, emphasis: false },
      ] },
    ];
    const tiles = moneyTiles(ledger, [{ money: { unbilled: 18200 } }, { money: { unbilled: 13250 } }, { money: null }]);
    expect(tiles.map((tile) => [tile.label, tile.value])).toEqual([["Owed to you", "$48,200"], ["Unbilled", "$31,450"], ["You owe", "$0"]]);
    expect(tiles[2]?.note).toBe("nothing due");
  });
});
