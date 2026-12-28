import { describe, expect, it } from "bun:test";

import { parseMarkup, priceWithMarkup } from "./order-review";

describe("owner markup typed on the phone", () => {
  it("reads a percent the way people type it", () => {
    expect(parseMarkup("15")).toBe(15);
    expect(parseMarkup(" 15% ")).toBe(15);
    expect(parseMarkup("12,5")).toBe(12.5);
    expect(parseMarkup("0")).toBe(0);
  });
  it("refuses what is not a markup", () => {
    expect(parseMarkup("")).toBeNull();
    expect(parseMarkup("-5")).toBeNull();
    expect(parseMarkup("abc")).toBeNull();
    expect(parseMarkup("5000")).toBeNull();
  });
  it("adds the markup to the approved price to the cent", () => {
    expect(priceWithMarkup(4850, 15)).toBe(5577.5);
    expect(priceWithMarkup(100.1, 0)).toBe(100.1);
  });
});
