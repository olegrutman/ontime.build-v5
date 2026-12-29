import { describe, expect, it } from "bun:test";

import { answerProblem, emptyRfiDraft, filterRfis, rfiCreateInput, rfiDraftProblem, rfiLine, type RfiRow, rfiTone } from "./rfis";

const row = (over: Partial<RfiRow>): RfiRow => ({
  id: "11111111-1111-4111-8111-111111111111", number: "RFI-001", title: "Beam size at garage", question: "Which beam?", status: "open", statusLabel: "Open",
  tone: "amber", urgencyLabel: null, fromCompany: "IMIS, LLC", toCompany: "Haley Custom Homes", dueDate: null, yourMove: false, ...over,
});
const P = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

describe("RFIs on the phone", () => {
  const rfis = [row({}), row({ id: "2", number: "RFI-002", title: "Window header", status: "answered" }), row({ id: "3", number: "RFI-003", title: "Stair width", status: "void" })];

  it("All shows every RFI, voided ones included; a status tab keeps only that status", () => {
    expect(filterRfis(rfis, "ALL", "").map((rfi) => rfi.number)).toEqual(["RFI-001", "RFI-002", "RFI-003"]);
    expect(filterRfis(rfis, "answered", "").map((rfi) => rfi.number)).toEqual(["RFI-002"]);
    expect(filterRfis(rfis, "closed", "")).toEqual([]);
  });

  it("search looks at the title and the RFI number, in any letter case", () => {
    expect(filterRfis(rfis, "ALL", " WINDOW ").map((rfi) => rfi.number)).toEqual(["RFI-002"]);
    expect(filterRfis(rfis, "ALL", "rfi-003").map((rfi) => rfi.number)).toEqual(["RFI-003"]);
    expect(filterRfis(rfis, "open", "window")).toEqual([]);
  });

  it("the card line names both companies and the due day only when one is set", () => {
    expect(rfiLine(row({}))).toBe("From: IMIS, LLC · To: Haley Custom Homes");
    expect(rfiLine(row({ dueDate: "2026-06-18", toCompany: null }))).toBe("From: IMIS, LLC · To: — · Due: Jun 18, 2026");
  });

  it("a status colour from a newer backend stays a quiet mark", () => {
    expect(rfiTone("red")).toBe("red");
    expect(rfiTone("__unknown__")).toBe("neutral");
  });

  it("an RFI needs a title, a question and a company before it is sent", () => {
    const draft = emptyRfiDraft();
    expect(rfiDraftProblem(draft)).toBe("Give the RFI a title.");
    expect(rfiDraftProblem({ ...draft, title: " Beam " })).toBe("Write the question.");
    expect(rfiDraftProblem({ ...draft, title: "Beam", question: "Which?" })).toBe("Choose the company to send it to.");
    expect(rfiDraftProblem({ ...draft, title: "Beam", question: "Which?", toCompanyId: C })).toBeNull();
    expect(rfiDraftProblem({ ...draft, title: "x".repeat(201), question: "Which?", toCompanyId: C })).toBe("Keep the title under 200 characters.");
  });

  it("sends trimmed words, Normal urgency unless changed, and no due date unless chosen", () => {
    expect(rfiCreateInput(P, { ...emptyRfiDraft(), title: " Beam ", question: " Which? ", toCompanyId: C })).toEqual({
      id: P, title: "Beam", question: "Which?", urgency: "normal", toCompanyId: C, dueDate: null,
    });
  });

  it("an answer can't be empty", () => {
    expect(answerProblem("   ")).toBe("Type your answer.");
    expect(answerProblem("Use the 3-1/2 x 11-7/8 LVL.")).toBeNull();
  });
});
