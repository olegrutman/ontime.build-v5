import { describe, expect, test } from "bun:test";

import { draftProblem, firstLaterHour, newDraft, pickJob, saveInput, startTab, stepHour, toggleDay, withSendTime } from "./field-report-requests";

const defaults = { kind: "daily_report", days: [1, 2, 3, 4, 5], sendTime: "15:00", viaText: true, viaEmail: true, skipIfSubmitted: true, followupTime: "17:00" };
const target = (projectId: string, companyId: string) => ({ projectId, project: `Job ${projectId}`, companyId, company: `Co ${companyId}`, leadName: null, people: [] });
const hours = ["05:00", "15:00", "16:00", "17:00", "21:00"].map((value) => ({ value }));

describe("Field Report request setup", () => {
  test("a new request starts weekdays at 3 PM with a 5 PM second request, as on the website", () => {
    const draft = newDraft({ targets: [target("a", "x"), target("b", "y")], defaults });
    expect(draft).toMatchObject({ id: null, projectId: "", days: [1, 2, 3, 4, 5], sendTime: "15:00", followupTime: "17:00", enabled: true });
  });
  test("one job with one hired company is already chosen; Set up chooses its own", () => {
    expect(newDraft({ targets: [target("a", "x")], defaults })).toMatchObject({ projectId: "a", targetCompanyId: "x" });
    expect(newDraft({ targets: [target("a", "x"), target("b", "y")], defaults }, { projectId: "b", companyId: "y" })).toMatchObject({ projectId: "b", targetCompanyId: "y" });
  });
  test("choosing a job picks its only company and forgets the person", () => {
    const draft = { ...newDraft({ targets: [], defaults }), recipientUserId: "p" };
    expect(pickJob(draft, [target("a", "x"), target("b", "y"), target("b", "z")], "a")).toMatchObject({ targetCompanyId: "x", recipientUserId: null });
    expect(pickJob(draft, [target("b", "y"), target("b", "z")], "b").targetCompanyId).toBe("");
  });
  test("a request needs a job, a company and a day, and its second request must be later", () => {
    const ok = newDraft({ targets: [target("a", "x")], defaults });
    expect(draftProblem(ok)).toBeNull();
    expect(draftProblem({ ...ok, projectId: "" })).toBe("Choose a job.");
    expect(draftProblem({ ...ok, targetCompanyId: "" })).toBe("Choose the company to ask.");
    expect(draftProblem({ ...ok, days: [] })).toBe("Choose at least one day.");
    expect(draftProblem({ ...ok, followupTime: "15:00" })).toBe("The second request must be later than the first.");
  });
  test("moving the first request past the second drops the second", () => {
    const draft = newDraft({ targets: [target("a", "x")], defaults });
    expect(withSendTime(draft, "16:00").followupTime).toBe("17:00");
    expect(withSendTime(draft, "17:00").followupTime).toBeNull();
  });
  test("days toggle and stay in week order; hours step within what is offered", () => {
    expect(toggleDay([1, 3], 2)).toEqual([1, 2, 3]);
    expect(toggleDay([1, 2, 3], 2)).toEqual([1, 3]);
    expect(stepHour(hours, "15:00", 1)).toBe("16:00");
    expect(stepHour(hours, "05:00", -1)).toBeNull();
    expect(stepHour(hours, "16:00", -1, "15:00")).toBeNull();
    expect(firstLaterHour(hours, "21:00")).toBeNull();
  });
  test("a company with nobody to ask opens on what it receives; an unknown kind is never sent", () => {
    expect(startTab({ targets: [], received: [{}] as never })).toBe("received");
    expect(startTab({ targets: [target("a", "x")], received: [] })).toBe("sent");
    expect(saveInput({ ...newDraft({ targets: [target("a", "x")], defaults }), kind: "__unknown__" })).toBeNull();
  });
});
