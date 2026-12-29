import { describe, expect, it, test } from "bun:test";

import { filterOrders, historyWhen, hoursLabel, orderGroups, startingOrderFilter, trailSteps, trailTone } from "./orders-view";

const orders = [
  { number: "WO-1", title: "Deck framing", summary: null, scope: "Joists · Posts", filters: ["approved_filter"] },
  { number: "WO-2", title: "Garage door", summary: "Reframe opening", scope: null, filters: ["my_action", "in_progress"] },
];

test("All shows every order; a filter shows only the orders under it", () => {
  expect(filterOrders(orders, "all", "").length).toBe(2);
  expect(filterOrders(orders, "my_action", "").map((order) => order.number)).toEqual(["WO-2"]);
  expect(filterOrders(orders, "withdrawn_filter", "")).toEqual([]);
});

test("search looks in the number, title, summary and scope, in any letter case", () => {
  expect(filterOrders(orders, "all", "  POSTS ").map((order) => order.number)).toEqual(["WO-1"]);
  expect(filterOrders(orders, "all", "reframe").map((order) => order.number)).toEqual(["WO-2"]);
  expect(filterOrders(orders, "approved_filter", "wo-2")).toEqual([]);
});

test("the list opens on Action only when something waits on the company", () => {
  expect(startingOrderFilter([{ key: "all", count: 4 }, { key: "my_action", count: 1 }])).toBe("my_action");
  expect(startingOrderFilter([{ key: "all", count: 4 }, { key: "my_action", count: 0 }])).toBe("all");
});

test("the trail paints finished steps, the waiting step, and nothing for a closed order", () => {
  expect(trailSteps({ reached: 2, pending: true, closed: false })).toEqual(["done", "done", "waiting", "idle"]);
  expect(trailSteps({ reached: 3, pending: false, closed: false })).toEqual(["done", "done", "done", "done"]);
  expect(trailSteps({ reached: -1, pending: false, closed: true })).toEqual(["idle", "idle", "idle", "idle"]);
});

test("a trail tone this version doesn't know stays quiet", () => {
  expect(trailTone("approved")).toBe("green");
  expect(trailTone("__unknown__")).toBe("neutral");
});

test("history times read as how long ago", () => {
  const now = new Date("2026-12-28T12:00:00Z");
  expect(historyWhen("2026-12-28T11:59:40Z", now)).toBe("Just now");
  expect(historyWhen("2026-12-28T10:00:00Z", now)).toBe("2 hours ago");
  expect(historyWhen("2026-12-25T12:00:00Z", now)).toBe("3 days ago");
});

test("hours read in words", () => {
  expect(hoursLabel(1)).toBe("1 hour");
  expect(hoursLabel(2.5)).toBe("2.5 hours");
});

describe("the order list's groups", () => {
  const row = (id: string, extra: Partial<{ yourMove: boolean; closed: boolean; tone: string }> = {}) => ({
    id,
    yourMove: extra.yourMove ?? false,
    closed: extra.closed ?? false,
    trail: { tone: extra.tone ?? "pending" },
  });

  it("puts what waits on the company first and each order in one group only", () => {
    const groups = orderGroups([row("a", { tone: "approved" }), row("b", { yourMove: true }), row("c"), row("d", { closed: true, yourMove: true })]);
    expect(groups.map((group) => [group.key, group.data.map((order) => order.id)])).toEqual([
      ["waiting", ["b"]],
      ["progress", ["c"]],
      ["approved", ["a"]],
      ["closed", ["d"]],
    ]);
  });

  it("leaves out empty groups", () => {
    expect(orderGroups([row("a")]).map((group) => group.key)).toEqual(["progress"]);
  });
});
