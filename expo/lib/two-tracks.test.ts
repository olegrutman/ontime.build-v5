import { describe, expect, test } from "bun:test";

import { billingCell, historyTone, priceMarks, shortPricing, shownHistory, summaryMark, workBars, workMarks, workStep, workText } from "./two-tracks";

describe("the work track", () => {
  test("marks the step it stands on and turns green only when completed", () => {
    expect(workBars({ label: "Not started", step: 0 })).toEqual(["idle", "idle", "idle"]);
    expect(workBars({ label: "In progress", step: 1 })).toEqual(["done", "done", "idle"]);
    expect(workBars({ label: "Completed", step: 2 })).toEqual(["settled", "settled", "settled"]);
    expect(workMarks({ label: "Not started", step: 0 })).toEqual(["current", "idle", "idle"]);
    expect(workMarks({ label: "In progress", step: 1 })).toEqual(["done", "current", "idle"]);
    expect(workMarks({ label: "Completed", step: 2 })).toEqual(["settled", "settled", "settled"]);
  });
  test("reads the step from the words when the number is missing", () => {
    expect(workStep({ label: "In progress" })).toBe(1);
    expect(workStep({ label: "Something new" })).toBe(0);
  });
  test("says how many items are finished only while several are under way", () => {
    expect(workText({ label: "In progress", step: 1, done: 2, total: 3 })).toBe("In progress · 2 of 3");
    expect(workText({ label: "In progress", step: 1, done: 0, total: 1 })).toBe("In progress");
    expect(workText({ label: "Completed", step: 2, done: 3, total: 3 })).toBe("Completed");
  });
});

describe("the price track", () => {
  const waiting = { reached: 2, pending: true, closed: false, tone: "pending" };
  test("is amber only when the price waits on the person's own company", () => {
    expect(priceMarks(waiting, true)).toEqual(["done", "done", "yours", "idle"]);
    expect(priceMarks(waiting, false)).toEqual(["done", "done", "current", "idle"]);
  });
  test("an approved price is green even while the work is unfinished", () => {
    expect(priceMarks({ reached: 3, pending: false, closed: false, tone: "approved" }, false)).toEqual(["settled", "settled", "settled", "settled"]);
  });
  test("a rejected or withdrawn order lights nothing", () => {
    expect(priceMarks({ reached: -1, pending: false, closed: true, tone: "rejected" }, false)).toEqual(["idle", "idle", "idle", "idle"]);
  });
});

describe("the drawn order screen's words", () => {
  test("shortens the pricing type for a list card and leaves unknown ones alone", () => {
    expect(shortPricing("Time & materials")).toBe("T&M");
    expect(shortPricing("Fixed price")).toBe("Fixed");
    expect(shortPricing("Not to exceed")).toBe("NTE");
    expect(shortPricing("Unit price")).toBe("Unit price");
    expect(shortPricing(null)).toBeNull();
  });

  test("splits the billing words into a label and a figure", () => {
    expect(billingCell("Invoiced · $1,200.00")).toEqual({ label: "Invoiced", value: "$1,200.00" });
    expect(billingCell("Paid")).toEqual({ label: "Billing", value: "Paid" });
    expect(billingCell(null)).toBeNull();
  });

  test("reads the outside approval mark from its summary", () => {
    expect(summaryMark("Outside approval: waiting")).toBe("Waiting");
    expect(summaryMark("Not sent")).toBe("Not sent");
  });

  test("gives the green dot only to lines about something agreed or finished", () => {
    expect(historyTone("approved the price")).toBe("settled");
    expect(historyTone("marked an item completed")).toBe("settled");
    expect(historyTone("sent up for approval")).toBe("plain");
    expect(historyTone("rejected the approved price")).toBe("plain");
  });

  test("shows three history lines until all are asked for", () => {
    expect(shownHistory([1, 2, 3, 4, 5], false)).toEqual({ rows: [1, 2, 3], hidden: 2 });
    expect(shownHistory([1, 2, 3, 4, 5], true)).toEqual({ rows: [1, 2, 3, 4, 5], hidden: 0 });
    expect(shownHistory([1, 2], false)).toEqual({ rows: [1, 2], hidden: 0 });
  });
});
