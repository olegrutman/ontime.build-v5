import { describe, expect, it } from "bun:test";

import { AMOUNT_PROBLEM, PERIOD_PROBLEM, REPORT_FRESH_MS, type Report, barSize, fetchCurrentReport, fetchKey, forgetReports, keepReport, recallReport, reportFigures, reportIsFresh, shouldRetryReport, costProblem, dayDate, isoDay, parseReportKey, periodProblem, reportKey, scaleLabel, wholeYear, yearRange } from "./reports";

describe("Reports on the phone", () => {
  it("shares an in-flight read when no finishing costs changed", async () => {
    forgetReports();
    const deferred = Promise.withResolvers<Report>();
    let calls = 0;
    const ask = () => { calls += 1; return deferred.promise; };
    const first = fetchCurrentReport("shared", ask);
    expect(fetchCurrentReport("shared", ask)).toBe(first);
    const report = { company: "Shared" } as Report;
    deferred.resolve(report);
    expect(await first).toBe(report);
    expect(calls).toBe(1);
    expect(recallReport("shared")).toBe(report);
  });

  it("a save starts a new read and old answers cannot overwrite it or clear its request", async () => {
    forgetReports();
    const old = Promise.withResolvers<Report>();
    const fresh = Promise.withResolvers<Report>();
    const before = fetchCurrentReport("saved", () => old.promise);
    forgetReports();
    const after = fetchCurrentReport("saved", () => fresh.promise);
    old.resolve({ company: "Old finishing costs" } as Report);
    // Let the old request hand over to the new one, which is still pending.
    await Promise.resolve();
    await Promise.resolve();
    expect(recallReport("saved")).toBeNull();
    expect(fetchCurrentReport("saved", () => { throw new Error("Duplicate read"); })).toBe(after);
    const saved = { company: "Saved finishing costs" } as Report;
    fresh.resolve(saved);
    expect(await before).toBe(saved);
    expect(await after).toBe(saved);
    expect(recallReport("saved")).toBe(saved);
    expect(reportIsFresh("saved")).toBe(true);
  });

  it("a late pre-save answer keeps the newer already-cached forecast", async () => {
    forgetReports();
    const old = Promise.withResolvers<Report>();
    const before = fetchCurrentReport("late", () => old.promise);
    await Promise.resolve();
    forgetReports();
    const saved = { company: "New forecast" } as Report;
    await fetchCurrentReport("late", () => Promise.resolve(saved));
    old.resolve({ company: "Old forecast" } as Report);
    expect(await before).toBe(saved);
    expect(recallReport("late")).toBe(saved);
  });

  it("an invalidated failed read asks again rather than showing a pre-save failure", async () => {
    forgetReports();
    const old = Promise.withResolvers<Report>();
    const saved = { company: "Calculated finishing costs" } as Report;
    let calls = 0;
    const before = fetchCurrentReport("removed", () => ++calls === 1 ? old.promise : Promise.resolve(saved));
    await Promise.resolve();
    forgetReports();
    old.reject(new Error("Old read failed"));
    expect(await before).toBe(saved);
    expect(calls).toBe(2);
    expect(recallReport("removed")).toBe(saved);
  });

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

  it("Billed / Cash and the pending switch read the same fetched report", () => {
    const base = { start: "2026-01-01", end: "2026-12-31" };
    expect(fetchKey({ ...base })).toBe(fetchKey({ ...base }));
    expect(fetchKey({ ...base, projectId: "p" })).not.toBe(fetchKey(base));
    const views = { billed: { n: 1 }, billedPending: { n: 2 }, cash: { n: 3 }, cashPending: { n: 4 } };
    const report = { views } as unknown as Report;
    expect(reportFigures(report, { basis: "billed", pending: false })).toBe(report.views!.billed);
    expect(reportFigures(report, { basis: "billed", pending: true })).toBe(report.views!.billedPending);
    expect(reportFigures(report, { basis: "cash", pending: false })).toBe(report.views!.cash);
    expect(reportFigures(report, { basis: "cash", pending: true })).toBe(report.views!.cashPending);
    expect(reportFigures({ views: null } as unknown as Report, { basis: "cash", pending: true })).toBeNull();
  });

  it("only a server failure is tried a second time", () => {
    expect(shouldRetryReport(500, false)).toBe(true);
    expect(shouldRetryReport(503, false)).toBe(true);
    expect(shouldRetryReport(400, false)).toBe(false);
    expect(shouldRetryReport(403, false)).toBe(false);
    expect(shouldRetryReport(404, false)).toBe(false);
    expect(shouldRetryReport(null, false)).toBe(false);
    expect(shouldRetryReport(500, true)).toBe(false);
  });
});
