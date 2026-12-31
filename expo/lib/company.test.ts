import { describe, expect, test } from "bun:test";

import { changedSwitches, filterPartners, inviteProblem, leavesProjectEmpty, partnerCount, switchValues } from "./company";

const row = (name: string) => ({ key: name, name, tag: null, detail: null, last: null, projects: "1 project", search: name.toLowerCase() });
const member = { permissions: [{ key: "can_create_pos", label: "", description: "", value: true }, { key: "can_manage_team", label: "", description: "", value: false }] };

describe("My Team and Partners", () => {
  test("search keeps matching rows and drops empty groups", () => {
    const groups = [{ label: "Subcontractors", rows: [row("Pacifico Builders"), row("Acme Framing")] }, { label: "Suppliers", rows: [row("Timber Supply")] }];
    expect(filterPartners(groups, "  ACME ")).toEqual([{ label: "Subcontractors", rows: [row("Acme Framing")] }]);
    expect(partnerCount(filterPartners(groups, ""))).toBe(3);
  });
  test("only switches that differ from what is saved are sent", () => {
    expect(switchValues(member, { can_manage_team: true })).toEqual({ can_create_pos: true, can_manage_team: true });
    expect(changedSwitches(member, { can_manage_team: true, can_create_pos: true })).toEqual({ can_manage_team: true });
    expect(changedSwitches(member, {})).toEqual({});
  });
  test("taking the last person off a project asks first", () => {
    const person = { assignedProjectIds: ["p"] };
    expect(leavesProjectEmpty(person, { id: "p", people: 1 }, false)).toBe(true);
    expect(leavesProjectEmpty(person, { id: "p", people: 2 }, false)).toBe(false);
    expect(leavesProjectEmpty(person, { id: "p", people: 1 }, true)).toBe(false);
  });
  test("an invitation needs an email, and a role when the company has more than one", () => {
    expect(inviteProblem("nope", null, ["a"])).toBe("Enter the person's email address.");
    expect(inviteProblem("a@b.co", null, ["a", "b"])).toBe("Choose a role for this person.");
    expect(inviteProblem("a@b.co", null, ["a"])).toBeNull();
    expect(inviteProblem(" a@b.co ", "FS", ["a", "b"])).toBeNull();
  });
});
