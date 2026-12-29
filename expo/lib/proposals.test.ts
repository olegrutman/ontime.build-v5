import { expect, test } from "bun:test";

import { type ProposalForm, chooseRecipient, defaultScope, draftFromForm, draftProblem, milestoneAmount, proposalValues, quoteTotals, scopeWarning, toggleOrder } from "./proposals";

const order = (id: string, amount: number, extra: Partial<ProposalForm["orders"][number]> = {}) => ({ id, number: `WO-${id}`, title: id, location: null, description: null, scope: [], amount, materials: false, equipment: false, inQuote: null, ...extra });
const form = (patch: Partial<ProposalForm> = {}): ProposalForm => ({
  project: { id: "p", name: "Project" },
  number: null,
  issuer: { name: "IMIS", address: "", phone: null },
  recipients: [{ id: "gc", name: "Haley Custom Homes", address: "7555 E Hampden Ave", phone: "720" }],
  ownerNote: null,
  orders: [order("a", 1000), order("b", 500, { materials: true }), order("c", 250, { equipment: true })],
  scopeOptions: [],
  standardTerms: "Standard",
  values: {
    orderIds: [], title: "Proposal", intro: "", validityDays: 30, paymentTerms: "", markupPercent: 0, taxPercent: 0, recipientId: "gc",
    clientName: "", clientCompany: "Haley Custom Homes", clientEmail: "", clientPhone: "720", clientAddress: "7555 E Hampden Ave", siteAddress: "",
    scopeNotes: "", exclusions: "", termsText: "", depositNote: "", scopeType: "labor_materials_equipment", showNumbers: true, milestones: [],
  },
  blocked: null,
  ...patch,
});

test("the quote totals subtotal, then markup, then tax on both", () => {
  const f = form();
  const draft = { ...toggleOrder(toggleOrder(draftFromForm(f), "a"), "b"), markup: "10", tax: "8" };
  const totals = quoteTotals(f, draft);
  expect(totals.subtotal).toBe(1500);
  expect(totals.markup).toBe(150);
  expect(totals.tax).toBeCloseTo(132, 6);
  expect(totals.total).toBeCloseTo(1782, 6);
});

test("a payment is a share of the total or a fixed amount", () => {
  expect(milestoneAmount({ label: "Deposit", due: "", basis: "percent", value: "50" }, 1782)).toBe(891);
  expect(milestoneAmount({ label: "Final", due: "", basis: "amount", value: "$1,000" }, 1782)).toBe(1000);
});

test("what the chosen work orders carry decides what a new quote includes, and a mismatch is flagged", () => {
  const f = form();
  expect(defaultScope([f.orders[0]!])).toBe("labor_only");
  expect(defaultScope([f.orders[0]!, f.orders[1]!])).toBe("labor_materials");
  expect(defaultScope(f.orders)).toBe("labor_materials_equipment");
  const draft = toggleOrder(toggleOrder(draftFromForm(f), "a"), "c");
  expect(scopeWarning(f, draft)).toBeNull();
  expect(scopeWarning(f, { ...draft, scopeType: "labor_only" })).toContain("labor only");
  expect(scopeWarning(f, { ...draft, scopeType: "labor_materials" })).toContain("does not include equipment");
});

test("a quote needs a work order and someone it is addressed to", () => {
  const f = form();
  const draft = draftFromForm(f);
  expect(draftProblem(f, draft)).toBe("Add at least one work order to the proposal.");
  const picked = toggleOrder(draft, "a");
  expect(draftProblem(f, picked)).toBeNull();
  expect(draftProblem(f, { ...picked, clientCompany: "", clientName: "" })).toBe("Add the client name or company this quote is addressed to.");
  const two = form({ recipients: [...form().recipients, { id: "x", name: "Other GC", address: "", phone: null }] });
  expect(draftProblem(two, { ...toggleOrder(draftFromForm(two), "a"), recipientId: null, clientCompany: "Someone" })).toBe("Choose the paying company before creating the proposal.");
});

test("choosing the paying company fills in its details", () => {
  const f = form();
  const draft = chooseRecipient(f, { ...draftFromForm(f), clientName: "Old", clientCompany: "", clientPhone: "" }, "gc");
  expect(draft).toMatchObject({ recipientId: "gc", clientCompany: "Haley Custom Homes", clientAddress: "7555 E Hampden Ave", clientPhone: "720", clientName: "" });
});

test("only ids, answers and the schedule travel; no amounts for the work orders", () => {
  const f = form();
  const draft = { ...toggleOrder(toggleOrder(draftFromForm(f), "b"), "a"), markup: "12.5", validityDays: "", milestones: [{ label: "Deposit", due: "On acceptance", basis: "percent" as const, value: "40" }, { label: "", due: "", basis: "amount" as const, value: "" }] };
  const values = proposalValues(f, draft);
  expect(values.orderIds).toEqual(["b", "a"]);
  expect(values.markupPercent).toBe(12.5);
  expect(values.validityDays).toBe(30);
  expect(values.scopeType).toBe("labor_materials");
  expect(values.milestones).toEqual([{ label: "Deposit", due: "On acceptance", basis: "percent", percent: 40, amount: 0 }]);
  expect(JSON.stringify(values)).not.toContain("1000");
});
