import { describe, expect, it } from "bun:test";

import { crewDecisions, workDate } from "./crew-review";

describe("deciding a crew's hours on the phone", () => {
  it("needs a choice for every entry before anything is sent", () => {
    expect(crewDecisions(["a", "b"], { a: { accept: true, reason: "" } })).toEqual({ problem: "Accept or reject the last entry first.", decisions: [] });
    expect(crewDecisions(["a", "b", "c"], {}).problem).toBe("Accept or reject 3 more entries first.");
  });
  it("needs a reason the crew can read for every rejection", () => {
    const result = crewDecisions(["a", "b"], { a: { accept: true, reason: "" }, b: { accept: false, reason: "   " } });
    expect(result.problem).toMatch(/why/);
    expect(result.decisions).toEqual([]);
  });
  it("sends one decision per entry, with the reason only on rejections", () => {
    expect(crewDecisions(["a", "b"], { a: { accept: true, reason: "ignored" }, b: { accept: false, reason: " 2 hours too many " } })).toEqual({
      problem: null,
      decisions: [
        { entryId: "a", accept: true },
        { entryId: "b", accept: false, reason: "2 hours too many" },
      ],
    });
  });
  it("shows a saved work date without shifting the day", () => {
    expect(workDate("2026-06-18")).toBe("Jun 18");
    expect(workDate("2026-01-01")).toBe("Jan 1");
    expect(workDate(null)).toBeNull();
  });
});
