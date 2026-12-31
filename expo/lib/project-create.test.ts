import { describe, expect, test } from "bun:test";

import { answerYes, draftStarted, emptyDraft, emptyMemberForm, mayStartProject, memberFromForm, memberProblem, tapYesNo, toggleFloor, typedAmount, withSelfPerform } from "./project-create";

describe("new project", () => {
  test("a General Contractor, Subcontractor or Supplier starts projects; a Crew does not", () => {
    expect(["General Contractor", "Subcontractor", "Supplier", "Crew", undefined].map(mayStartProject)).toEqual([true, true, true, false, false]);
  });
  test("leaving asks first only once something was entered", () => {
    const draft = emptyDraft();
    expect(draftStarted(draft)).toBe(false);
    expect(draftStarted({ ...draft, basics: { ...draft.basics, name: "Smith Residence" } })).toBe(true);
  });
  test("a company needs a name, an email when invited, a role, and a trade for a Subcontractor or Crew", () => {
    const form = { ...emptyMemberForm("Crew"), companyName: "Ace Framing", contactEmail: "ace@example.com" };
    expect(memberProblem({ ...form, companyName: " " }, [])).toBe("Enter the company's name.");
    expect(memberProblem({ ...form, contactEmail: "ace" }, [])).toBe("Enter the email address the invitation goes to.");
    expect(memberProblem({ ...form, role: null }, [])).toBe("Choose their role on this project.");
    expect(memberProblem(form, [])).toBe("Choose their trade.");
    expect(memberProblem({ ...form, trade: "Other" }, [])).toBe("Name their trade.");
    expect(memberProblem({ ...form, role: "Supplier" }, [])).toBeNull();
    const added = memberFromForm({ ...form, trade: "Framer" });
    expect(added).toMatchObject({ companyName: "Ace Framing", role: "Crew", trade: "Framer", orgId: null });
    expect(memberProblem({ ...form, trade: "Framer", contactEmail: "ACE@example.com" }, [added])).toBe("That email is already on the list.");
    expect(memberFromForm({ ...form, role: "Supplier", trade: "Framer" }).trade).toBeNull();
  });
  test("self-performing drops the companies that would have billed you", () => {
    const draft = emptyDraft();
    const crew = memberFromForm({ ...emptyMemberForm("Crew"), companyName: "Ace", contactEmail: "a@b.co", trade: "Framer" });
    const supplier = memberFromForm({ ...emptyMemberForm("Supplier"), companyName: "Yard", contactEmail: "y@b.co" });
    const next = withSelfPerform({ ...draft, team: [crew, supplier] }, true, ["Crew"]);
    expect(next.selfPerform).toBe(true);
    expect(next.team.map((member) => member.companyName)).toEqual(["Yard"]);
  });
  test("typed amounts", () => {
    expect(typedAmount("$250,000")).toBe(250000);
    expect(typedAmount("")).toBeNull();
    expect(typedAmount("abc")).toBeUndefined();
  });
  test("yes-or-no answers of every kind", () => {
    expect(tapYesNo("yes_no", null, true)).toBe("yes");
    expect(tapYesNo("yes_no", "yes", true)).toBeNull();
    expect(tapYesNo("yes_no_percent", null, true)).toEqual({ enabled: true, percent: "" });
    expect(tapYesNo("yes_no_percent", { enabled: true, percent: 4 }, true)).toEqual({ enabled: true, percent: 4 });
    expect(tapYesNo("yes_no_floors", { enabled: true, floors: ["L1"] }, false)).toBe("no");
    expect(tapYesNo("yes_no_subtype", "no", true)).toEqual({ enabled: true, subtype: "" });
    expect([answerYes("yes"), answerYes("no"), answerYes(null), answerYes({ enabled: true }), answerYes("2-story")]).toEqual([true, false, null, true, null]);
    expect(toggleFloor({ enabled: true, floors: ["L1"] }, "Roof")).toEqual({ enabled: true, floors: ["L1", "Roof"] });
    expect(toggleFloor({ enabled: true, floors: ["L1", "Roof"] }, "L1")).toEqual({ enabled: true, floors: ["Roof"] });
  });
});
