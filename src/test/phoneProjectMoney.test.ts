import { describe, expect, it } from "vitest";

import { projectEquipment, projectOwnerMoney } from "@/lib/api-schemas/project-money";
import { equipmentCardSub, equipmentEntryDetails, equipmentPrivacyNote, equipmentRentalPeriod } from "@/lib/equipmentCost";
import type { EquipmentCost } from "@/lib/equipmentCostData";
import { newOwnerBillingProblem, ownerBillingCollected, ownerBillingTotals, ownerCollectedProblem } from "@/lib/ownerBillings";
import { ownerPriceCopy, ownerPriceMissing, saveOwnerPriceWith } from "@/lib/ownerPriceData";

const cost = (over: Partial<EquipmentCost>): EquipmentCost =>
  ({ id: "11111111-1111-4111-8111-111111111111", description: "Scissor lift", total_amount: 850, entry_date: "2026-06-18", equipment_vendor: "Sunbelt Rentals", equipment_invoice_number: "4411", rental_start: null, rental_end: null, cost_category: "equipment", tracker_category: null, equipment_document_path: null, tracker_receipt_path: null, ...over }) as EquipmentCost;
const project = { id: "22222222-2222-4222-8222-222222222222", name: "Job" };

describe("equipment costs", () => {
  it("words an entry, its rental period and the card line as the website does", () => {
    expect(equipmentEntryDetails(cost({}))).toBe("Sunbelt Rentals · Invoice 4411 · Jun 18, 2026");
    expect(equipmentRentalPeriod({ rental_start: "2026-06-01", rental_end: null })).toBe("On rent since Jun 1, 2026");
    expect(equipmentRentalPeriod({ rental_start: "2026-06-01", rental_end: "2026-06-18" })).toBe("On rent Jun 1, 2026 – Jun 18, 2026");
    expect(equipmentCardSub({ count: 0, latest: null })).toBe("No equipment costs logged yet. Open to add a rental invoice.");
    expect(equipmentCardSub({ count: 2, latest: { entry_date: "2026-06-18" } })).toBe("2 invoices logged · latest Jun 18, 2026");
  });
  it("tells a Crew the cost also shows in its Crew Tracker, and nobody else", () => {
    expect(equipmentPrivacyNote(true).main).toContain("Crew Tracker");
    expect(equipmentPrivacyNote(false).main).toBe("Only your company sees these costs. Each one counts once in your project cost and margin.");
  });
  it("totals the company's entries and counts what is on rent today", () => {
    const shown = projectEquipment(project, [cost({}), cost({ id: "33333333-3333-4333-8333-333333333333", total_amount: 100.005, rental_start: "2026-06-01", equipment_document_path: "a/b.jpg" })], { canAdd: true, isCrew: false, today: "2026-06-20", url: "u" });
    expect(shown.total).toBe(950.01);
    expect(shown.onRent).toBe(1);
    expect(shown.entries.map((entry) => [entry.onRent, entry.hasDocument])).toEqual([[false, false], [true, true]]);
  });
});

describe("owner price", () => {
  it("is missing until it is a positive amount", () => {
    expect([null, 0, -5, Number.NaN].map(ownerPriceMissing)).toEqual([true, true, true, true]);
    expect(ownerPriceMissing(250000)).toBe(false);
    expect(ownerPriceCopy(true)).toMatch(/^Not set/);
  });
  it("refuses zero without touching the database", async () => {
    const db = { from: () => { throw new Error("no write expected"); } };
    expect(await saveOwnerPriceWith(db as never, { projectId: "p", gcOrgId: "gc", userId: "u", contracts: [], amount: 0 })).toBe(false);
  });
  it("sets both price columns on the Owner → General Contractor agreement, and creates it when absent", async () => {
    const calls: unknown[] = [];
    const chain = { eq: () => chain, select: () => chain, maybeSingle: async () => ({ error: null }) };
    const db = { from: () => ({ update: (payload: unknown) => { calls.push(["update", payload]); return chain; }, insert: async (payload: unknown) => { calls.push(["insert", payload]); return { error: null }; } }) };
    const owner = { id: "c1", from_org_id: null, from_role: "Owner", to_org_id: "gc", to_role: "General Contractor", contract_sum: 1, owner_contract_value: 1 };
    expect(await saveOwnerPriceWith(db as never, { projectId: "p", gcOrgId: "gc", userId: "u", contracts: [owner] as never, amount: 250000 })).toBe(true);
    expect(await saveOwnerPriceWith(db as never, { projectId: "p", gcOrgId: "gc", userId: "u", contracts: [], amount: 90000 })).toBe(true);
    expect(calls[0]).toEqual(["update", { owner_contract_value: 250000, contract_sum: 250000 }]);
    expect(calls[1]).toEqual(["insert", { project_id: "p", from_org_id: null, from_role: "Owner", to_org_id: "gc", to_role: "General Contractor", status: "Active", created_by_user_id: "u", owner_contract_value: 90000, contract_sum: 90000 }]);
  });
});

describe("owner billings", () => {
  const rows = [
    { id: "44444444-4444-4444-8444-444444444444", billing_number: "1", billed_amount: 1000, collected_amount: 1000, billed_at: "2026-05-01", collected_at: "2026-05-20", notes: null },
    { id: "55555555-5555-4555-8555-555555555555", billing_number: null, billed_amount: 500, collected_amount: 200, billed_at: "2026-06-01", collected_at: "2026-06-10", notes: "partial" },
  ];
  it("collected can never exceed billed, and a billing number is used once per project", () => {
    expect(newOwnerBillingProblem({ billingNumber: "", billed: 0, collected: 0 }, rows)).toBe("Billed amount must be greater than 0");
    expect(newOwnerBillingProblem({ billingNumber: "", billed: 100, collected: -1 }, rows)).toBe("Collected amount cannot be negative");
    expect(newOwnerBillingProblem({ billingNumber: "", billed: 100, collected: 100.01 }, rows)).toBe("Collected can't exceed the billed amount");
    expect(newOwnerBillingProblem({ billingNumber: "1", billed: 100, collected: 0 }, rows)).toBe("Billing #1 already exists on this project");
    expect(newOwnerBillingProblem({ billingNumber: "2", billed: 100, collected: 100 }, rows)).toBeNull();
    expect(ownerCollectedProblem(501, 500)).toBe("Collected can't exceed the billed amount");
    expect(ownerCollectedProblem(500, 500)).toBeNull();
  });
  it("totals billed and collected and marks a billing collected only when paid in full", () => {
    expect(ownerBillingTotals(rows)).toEqual({ billed: 1500, collected: 1200 });
    expect(rows.map(ownerBillingCollected)).toEqual([true, false]);
    const shown = projectOwnerMoney(project, null, rows, "u");
    expect([shown.price, shown.billed, shown.collected, shown.billings[1]?.fullyCollected]).toEqual([null, 1500, 1200, false]);
  });
});
