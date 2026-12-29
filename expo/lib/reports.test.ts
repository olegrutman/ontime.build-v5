import { describe, expect, it } from "bun:test";

import { AMOUNT_PROBLEM, PERIOD_PROBLEM, REPORT_FRESH_MS, type Report, barSize, forgetReports, keepReport, recallReport, reportIsFresh, costProblem, dayDate, isoDay, parseReportKey, periodProblem, reportKey, scaleLabel, wholeYear, yearRange } from "./reports";

describe("Reports on the phone", () => {
  it("a year is January 1 through December 31, and only that range reads as a whole year", () => {
    expect(yearRange(2026)).toEqual({ start: "2026-01-01", end: "2026-12-31" });
    expect(wholeYear("2026-01-01", "2026-12-31")).toBe(2026);
    expect(wholeYear("2026-01-01", "2026-11-30")).toBeNull();
    expect(wholeYear("2025-01-01", "2026-12-31")).toBeNull();
  });

  it("a period needs real days, in order, no more than ten years apart", () => {
    expect(periodProblem("2026-01-01", "2026-12-31")).toBeNull();
    expect(periodProblem("2026-03-05", "2026-03-05")).toBeNull();
    expect(periodProblem("2026-12-31", "2026-01-01")).toBe(PERIOD_PROBLEM);
    expect(periodProblem("2026-02-30", "2026-12-31")).toBe(PERIOD_PROBLEM);
    expect(periodProblem("2010-01-01", "2026-12-31")).toBe(PERIOD_PROBLEM);
    expect(periodProblem("2016-01-01", "2025-12-31")).toBeNull();
  });

  it("a day survives the trip through the date picker", () => {
    expect(isoDay(dayDate("2026-01-01"))).toBe("2026-01-01");
    expect(isoDay(dayDate("2026-12-31"))).toBe("2026-12-31");
  });

  it("a report's key carries its whole query and refuses anything edited", () => {
    const company = { start: "2026-01-01", end: "2026-12-31", basis: "cash" as const, pending: true };
    expect(parseReportKey(reportKey(company))).toEqual(company);
    const project = { ...company, basis: "billed" as const, pending: false, projectId: "2fc51514-1baa-4581-8949-1f70fcef086a" };
    expect(parseReportKey(reportKey(project))).toEqual(project);
    expect(parseReportKey("company|2026-12-31|2026-01-01|cash|1")).toBeNull();
    expect(parseReportKey("company|2026-01-01|2026-12-31|accrual|1")).toBeNull();
    expect(parseReportKey("nope|2026-01-01|2026-12-31|cash|1")).toBeNull();
    expect(parseReportKey(undefined)).toBeNull();
  });

  it("finishing costs are plain dollar amounts; the pending amount may be left empty", () => {
    expect(costProblem("1200", "")).toBeNull();
    expect(costProblem("1200.50", "300")).toBeNull();
    expect(costProblem("0", "")).toBeNull();
    expect(costProblem("", "")).toBe(AMOUNT_PROBLEM);
    expect(costProblem("-5", "")).toBe(AMOUNT_PROBLEM);
    expect(costProblem("1,200", "")).toBe(AMOUNT_PROBLEM);
    expect(costProblem("12.345", "")).toBe(AMOUNT_PROBLEM);
    expect(costProblem("1200", "abc")).toBe(AMOUNT_PROBLEM);
  });

  it("chart bars scale to the largest month, and a real amount is never invisible", () => {
    expect(barSize(100, 100, 120)).toBe(120);
    expect(barSize(50, 100, 120)).toBe(60);
    expect(barSize(0, 100, 120)).toBe(0);
    expect(barSize(1, 100_000, 120)).toBe(2);
    expect(barSize(10, 0, 120)).toBe(0);
    expect(scaleLabel(165_349.95)).toBe("$165K");
    expect(scaleLabel(1_250_000)).toBe("$1.3M");
    expect(scaleLabel(950)).toBe("$950");
  });

  it("a report just loaded is not asked for again for half a minute, and a save forgets every kept report", () => {
    const report = { company: "IMIS" } as Report;
    keepReport("a", report, 1_000);
    expect(recallReport("a")).toBe(report);
    expect(reportIsFresh("a", 1_000 + REPORT_FRESH_MS - 1)).toBe(true);
    expect(reportIsFresh("a", 1_000 + REPORT_FRESH_MS)).toBe(false);
    expect(reportIsFresh("b", 1_000)).toBe(false);
    forgetReports();
    expect(recallReport("a")).toBeNull();
    expect(reportIsFresh("a", 1_000)).toBe(false);
  });
});
