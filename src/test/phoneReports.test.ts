import { describe, expect, it } from "vitest";

import { finishingCostsProblem, Report, reportView } from "@/lib/api-schemas/reports";
import { applyFinishingCosts, type ReportProject, type YearlyReport } from "@/lib/yearlyReporting";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const base: ReportProject = {
  id: P1, name: "Barn", original_value: 39500, original_cost: 15000, approved_value: 50380, pending_value: 2000,
  billed: 46088.51, costs: 19060, collected: 40000, paid: 12000, equipment: 0, private_cost: 0, billed_to_date: 46088.51, unpaid: 6088.51, remaining: 4291.49,
  auto_remaining_cost: 560, auto_pending_cost: 500, auto_cost_parts: { labor: 560, materials: 0, other: 0, basis: "agreements" },
};
const noAgreement: ReportProject = { ...base, id: P2, name: "Shed", approved_value: null, remaining: null, billed: 1000, costs: 400, collected: 0, paid: 0, auto_remaining_cost: null, auto_cost_parts: null, auto_pending_cost: null, pending_value: 0 };
const report = (saved: Parameters<typeof applyFinishingCosts>[1] = null): YearlyReport => ({
  organization_type: "TC",
  projects: [applyFinishingCosts(base, saved), applyFinishingCosts(noAgreement, null)],
  monthly: [{ month: "2026-05", billed: 46088.51, costs: 19060, collected: 40000, paid: 12000 }],
});
const opts = { company: "IMIS, LLC", start: "2026-01-01", end: "2026-12-31" };
const view = (saved: Parameters<typeof applyFinishingCosts>[1] = null) => Report.parse(reportView(report(saved), opts)).views!;

describe("the phone's Reports", () => {
  it("Billed counts approved invoices and recorded costs; Cash counts confirmed money in and out", () => {
    const { billed, cash } = view();
    expect(billed.kpis.map((kpi) => [kpi.label, kpi.value])).toEqual([
      ["Billed in period", "$47,088.51"], ["Recorded costs in period", "$19,460.00"], ["Recorded profit in period", "$27,628.51"],
      ["Remaining to bill", "$4,291.49"], ["Remaining potential profit", "$3,731.49 · known"],
    ]);
    expect(cash.kpis.slice(0, 3).map((kpi) => [kpi.label, kpi.value])).toEqual([
      ["Collected in period", "$40,000.00"], ["Paid out in period", "$12,000.00"], ["Cash balance in period", "$28,000.00"],
    ]);
    // The forecast does not change between Billed and Cash.
    expect(cash.kpis[4]!.value).toBe(billed.kpis[4]!.value);
  });

  it("pending orders enter only the forecast figures, never billed income, cash or profit", () => {
    const { billed, billedPending } = view();
    expect(billedPending.kpis.slice(0, 3).map((kpi) => kpi.value)).toEqual(billed.kpis.slice(0, 3).map((kpi) => kpi.value));
    expect(billedPending.kpis[3]!.value).toBe("$6,291.49");
    // 4,291.49 − 560 unbilled, plus 2,000 − 500 pending.
    expect(billedPending.kpis[4]!.value).toBe("$5,231.49 · known");
    expect(billedPending.projects[0]!.summary[3]!.label).toBe("Unbilled · including pending");
  });

  it("a project without an agreement value is named, left out of the total and never shown as zero", () => {
    const { billed } = view();
    const unbilled = billed.kpis[3]!;
    expect(unbilled.note).toBe("1 project missing agreement value");
    expect(unbilled.rows[1]).toMatchObject({ name: "Shed", value: "Not recorded" });
    expect(unbilled.total).toBe("$4,291.49");
    const profit = billed.kpis[4]!;
    expect(profit.rows[1]).toMatchObject({ value: "Needs contract value", action: null });
    expect(profit.rows[1]!.note).toContain("no agreement value saved yet");
    expect(profit.unknownNote).toContain("1 project has missing information");
    expect(billed.projects[1]!.gapAction).toBeNull();
  });

  it("the company's own finishing-cost number replaces the calculation and says so", () => {
    const calculated = view().billed.projects[0]!;
    expect(calculated.summary[4]).toMatchObject({ value: "$3,731.49", note: "After $560.00 finishing costs · calculated" });
    expect(calculated.finishing).toMatchObject({ calculated: { status: "In use", total: "$560.00" }, saved: null, removeLabel: null, savedNote: null });
    // As on the website, the form opens with the pending-order cost in use, here the calculated one.
    const own = view({ remaining_cost: 700, pending_cost: null, as_of_date: "2026-12-31" }).billed.projects[0]!;
    expect(own.summary[4]).toMatchObject({ value: "$3,591.49", note: "After $700.00 finishing costs · your number" });
    expect(own.finishing).toMatchObject({ calculated: { status: "Not in use" }, saved: { cost: "700", pendingCost: "500" }, removeLabel: "Use calculated amount" });
    expect(own.finishing.savedNote).toBe("Your own number is in use: $700.00, saved for the report ending 2026-12-31. It stays in use for other date ranges until you change it.");
  });

  it("the chart has one column per month of the period, scaled to its largest bar", () => {
    const chart = view().billed.chart!;
    expect(chart.months).toHaveLength(12);
    expect(chart.months[4]).toMatchObject({ tick: "05", name: "May 2026", income: 46088.51, incomeText: "$46,088.51", costs: 19060 });
    expect(chart.months[0]).toMatchObject({ income: 0, costs: 0 });
    expect(chart.max).toBe(46088.51);
    expect(view().cash.chart).toMatchObject({ title: "Monthly confirmed cash", incomeLabel: "Collected", costsLabel: "Paid out", max: 40000 });
  });

  it("an account without financial access gets the notice and no figures", () => {
    const refused = Report.parse(reportView(null, opts));
    expect(refused.access?.title).toBe("Financial reporting access required");
    expect(refused.views).toBeNull();
    expect(Report.parse(reportView({ organization_type: "TC", projects: [], monthly: [] }, opts)).emptyText).toBe("No accessible company projects to report. Practice projects are excluded.");
    expect(Report.parse(reportView(report(), { ...opts, projectId: P1 })).eyebrow).toBe("IMIS, LLC · Project report");
  });

  it("finishing costs must be plain nonnegative dollar amounts; the pending amount may be left out", () => {
    expect(finishingCostsProblem("700", undefined)).toBeNull();
    expect(finishingCostsProblem("700.25", "40")).toBeNull();
    expect(finishingCostsProblem("-5", undefined)).toBe("Enter nonnegative dollar amounts with up to two decimal places.");
    expect(finishingCostsProblem("1,200", undefined)).not.toBeNull();
    expect(finishingCostsProblem("700", "x")).not.toBeNull();
    expect(finishingCostsProblem("7.123", undefined)).not.toBeNull();
  });
});
