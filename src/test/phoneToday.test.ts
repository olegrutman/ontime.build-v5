import { describe, expect, it } from "vitest";

import { orderNeedsReview, toIso } from "@/lib/api-schemas/today";

const mine = ["me"];

describe("phone Today: which submitted orders need my review", () => {
  it("needs my review when another company sent it to mine", () => {
    expect(orderNeedsReview({ org_id: "crew", assigned_to_org_id: "me", originating_org_id: null }, mine)).toBe(true);
  });
  it("does not when my own company wrote it", () => {
    expect(orderNeedsReview({ org_id: "me", assigned_to_org_id: "me", originating_org_id: null }, mine)).toBe(false);
  });
  it("does not when it is sent to another company", () => {
    expect(orderNeedsReview({ org_id: "me", assigned_to_org_id: "gc", originating_org_id: null }, mine)).toBe(false);
    expect(orderNeedsReview({ org_id: "me", assigned_to_org_id: null, originating_org_id: null }, mine)).toBe(false);
  });
  it("does not when my company started an order that was forwarded on", () => {
    expect(orderNeedsReview({ org_id: "sub", assigned_to_org_id: "me", originating_org_id: "me" }, mine)).toBe(false);
  });
});

describe("phone Today: dates", () => {
  it("turns saved timestamps into offset ISO strings and keeps missing ones empty", () => {
    expect(toIso("2026-12-01 10:00:00+00")).toBe("2026-12-01T10:00:00.000Z");
    expect(toIso(null)).toBeNull();
    expect(toIso("not a date")).toBeNull();
  });
});
