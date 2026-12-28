import { describe, expect, it } from "vitest";

import { attentionToShow, headerHealth, menuBadgeTotal, statusWords, type OverviewAttention } from "./project-overview";
import type { WaitingItem } from "./waiting";

const flag = (key: string): OverviewAttention => ({ key, tone: "amber", title: key, detail: "", value: "", pill: "", opens: "website", url: "https://x" });
const waiting = (kind: string) => ({ kind, id: "1" }) as unknown as WaitingItem;

describe("project Overview", () => {
  it("leaves out the invoice flag only when the invoices to approve are already listed one by one", () => {
    const flags = [flag("payables-pending"), flag("receivables-pending"), flag("orders-pending")];
    expect(attentionToShow(flags, [waiting("invoice")]).map((f) => f.key)).toEqual(["receivables-pending", "orders-pending"]);
    expect(attentionToShow(flags, [waiting("order")]).map((f) => f.key)).toEqual(["payables-pending", "receivables-pending", "orders-pending"]);
    expect(attentionToShow(flags, [])).toHaveLength(3);
  });

  it("leaves out the Field Report review flag when those reports are listed, and keeps other field flags", () => {
    const flags = [flag("field-review"), flag("field-blocker"), flag("field-missing")];
    expect(attentionToShow(flags, [waiting("field_report")]).map((f) => f.key)).toEqual(["field-blocker", "field-missing"]);
  });

  it("adds up what is waiting across every menu group", () => {
    const item = (badge: number) => ({ key: "k", label: "L", badge, opens: "website" as const, url: "u" });
    expect(menuBadgeTotal([{ title: null, items: [item(1), item(0)] }, { title: "More", items: [item(3)] }])).toBe(4);
    expect(menuBadgeTotal([])).toBe(0);
  });

  it("shows no health mark for a value it doesn't know, and words a status like the website", () => {
    expect(headerHealth("at_risk")).toEqual({ label: "At Risk", tone: "red" });
    expect(headerHealth("__unknown__")).toBeNull();
    expect(headerHealth(null)).toBeNull();
    expect(statusWords("on_hold")).toBe("On hold");
  });
});
