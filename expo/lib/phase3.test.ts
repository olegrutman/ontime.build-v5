import { describe, expect, it } from "bun:test";

import { invitationStatus, invitedLine } from "./invitation";
import { lineRejections, rejectedAmount } from "./invoice-review";

describe("rejecting some invoice lines", () => {
  const ids = ["a", "b", "c"];
  it("sends only the rejected lines, with trimmed reasons", () => {
    expect(lineRejections(ids, { b: "  Not installed yet " })).toEqual({ problem: null, rejections: [{ lineId: "b", reason: "Not installed yet" }] });
  });
  it("needs at least one rejected line and one approved line", () => {
    expect(lineRejections(ids, {}).problem).toMatch(/at least one line/);
    expect(lineRejections(ids, { a: "Wrong", b: "Wrong", c: "Wrong" }).problem).toMatch(/reject the whole invoice/);
  });
  it("needs a reason for every rejected line", () => {
    expect(lineRejections(ids, { a: "Wrong qty", b: "" }).problem).toMatch(/why each rejected line/);
  });
  it("treats a line switched back to Approve as approved", () => {
    expect(lineRejections(ids, { a: undefined, b: "Wrong qty" }).rejections).toEqual([{ lineId: "b", reason: "Wrong qty" }]);
  });
  it("adds up the rejected lines to the cent", () => {
    const lines = [{ id: "a", amount: 0.1 }, { id: "b", amount: 0.2 }, { id: "c", amount: 50 }];
    expect(rejectedAmount(lines, { a: "x", b: "y" })).toBe(0.3);
  });
});

describe("invitations", () => {
  it("reads in plain words", () => {
    expect(invitationStatus("INVITED")).toBe("Waiting for your answer");
    expect(invitationStatus("SOMETHING_NEW")).toBe("Other");
    expect(invitedLine("Subcontractor", "Haley Custom Homes")).toBe("Invited as Subcontractor by Haley Custom Homes");
    expect(invitedLine("Crew", null)).toBe("Invited as Crew");
  });
});
