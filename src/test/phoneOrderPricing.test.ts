import { describe, expect, it } from "vitest";

import {
  entryDetail,
  itemAddRule,
  itemCompletionRule,
  laborColumns,
  laborProblem,
  maximumProblem,
  pricingEntry,
  procurementRule,
  workRule,
} from "@/lib/api-schemas/order-pricing";
import { coEditRights } from "@/lib/coEditRights";
import type { ChangeOrder } from "@/types/changeOrder";

const TC = { orgId: "tc", isGC: false, isTC: true, isFC: false };
const FC = { orgId: "fc", isGC: false, isTC: false, isFC: true };
const GC = { orgId: "gc", isGC: true, isTC: false, isFC: false };
const order = (patch: Partial<ChangeOrder>) => ({ org_id: "tc", assigned_to_org_id: "gc", status: "draft", pricing_type: "fixed", created_by_role: "TC", ...patch }) as ChangeOrder;
const rights = (viewer: typeof TC, co: ChangeOrder, extra: { collaborators?: { organization_id: string; status: string }[]; nteUsedPercent?: number } = {}) =>
  coEditRights({ co, collaborators: extra.collaborators ?? [], isGC: viewer.isGC, isTC: viewer.isTC, isFC: viewer.isFC, myOrgId: viewer.orgId, nteUsedPercent: extra.nteUsedPercent });

describe("phone: a labor entry", () => {
  it("is refused in the website form's words until it is complete", () => {
    expect(laborProblem({ mode: "hourly", date: "2026-06-18" })).toBe("Enter hours greater than zero.");
    expect(laborProblem({ mode: "hourly", date: "2026-06-18", hours: 8 })).toBe("Enter an hourly rate greater than zero.");
    expect(laborProblem({ mode: "hourly", date: "2026-06-18", days: 2, hoursPerDay: 8, rate: 50 })).toBe("Enter crew size.");
    expect(laborProblem({ mode: "lump_sum", date: "2026-06-18", flat: 0 })).toBe("Enter an amount greater than zero.");
    expect(laborProblem({ mode: "hourly", date: "2026-06-18", hours: 8, rate: 65 })).toBeNull();
  });
  it("saves the base rate and the marked-up rate, and totals to the cent", () => {
    const entry = laborColumns({ mode: "hourly", date: "2026-06-18", hours: 8, rate: 65, markupPercent: 10 }, true);
    expect(entry.total).toBe(572);
    expect(entry.columns).toMatchObject({ pricing_mode: "hourly", hours: 8, base_hourly_rate: 65, hourly_rate: 71.5, markup_percent: 10, lump_sum: null, crew_size: null });
    expect(laborColumns({ mode: "hourly", date: "2026-06-18", hours: 3, rate: 33.33, markupPercent: 15 }, true).total).toBe(114.99);
  });
  it("never adds markup for a Crew", () => {
    const entry = laborColumns({ mode: "hourly", date: "2026-06-18", hours: 8, rate: 65, markupPercent: 10 }, false);
    expect(entry.total).toBe(520);
    expect(entry.columns.markup_percent).toBe(0);
  });
  it("works hours out from workers × days × hours a day and keeps the three figures", () => {
    const entry = laborColumns({ mode: "hourly", date: "2026-06-18", workers: 3, days: 2, hoursPerDay: 8, rate: 50 }, false);
    expect(entry.total).toBe(2400);
    expect(entry.columns).toMatchObject({ hours: 48, crew_size: 3, days: 2, hours_per_day: 8 });
  });
  it("saves a flat rate without hours", () => {
    const entry = laborColumns({ mode: "lump_sum", date: "2026-06-18", flat: 1000, markupPercent: 5 }, true);
    expect(entry.total).toBe(1050);
    expect(entry.columns).toMatchObject({ pricing_mode: "lump_sum", hours: null, base_lump_sum: 1000, lump_sum: 1050, hourly_rate: null });
  });
  it("reads back in plain words", () => {
    expect(entryDetail({ id: "e", org_id: "tc", entered_by_role: "TC", is_actual_cost: false, entry_date: null, pricing_mode: "hourly", hours: 8, base_hourly_rate: 65, hourly_rate: 71.5, markup_percent: 10, line_total: 572 })).toBe(
      "8.0 hours × $65.00 + 10% markup",
    );
  });
});

describe("phone: the not-to-exceed maximum", () => {
  it("is a hard stop, with what remains", () => {
    expect(maximumProblem("This entry", 900, 200, 1000)).toBe("This entry would go over the not-to-exceed maximum. $100.00 remains. Reduce it, or ask for an increase on the website.");
    expect(maximumProblem("This entry", 900, 100, 1000)).toBeNull();
  });
  it("counts an edited entry once, and ignores orders without a maximum", () => {
    expect(maximumProblem("This entry", 900, 300, 1000, 200)).toBeNull();
    expect(maximumProblem("This entry", 900, 5000, null)).toBeNull();
  });
});

describe("phone: who may add a price", () => {
  const base = { orderStatus: "draft", itemRejected: false, crewPriced: false };
  it("lets a Subcontractor price its draft, never a General Contractor", () => {
    const co = order({});
    expect(itemAddRule({ ...base, viewer: TC, rights: rights(TC, co) }).canAdd).toBe(true);
    expect(itemAddRule({ ...base, viewer: GC, rights: rights(GC, co) }).canAdd).toBe(false);
  });
  it("locks a Subcontractor's fixed prices once the order is sent, but keeps a running order open", () => {
    const sent = order({ status: "approved" });
    expect(itemAddRule({ ...base, orderStatus: "approved", viewer: TC, rights: rights(TC, sent) }).canAdd).toBe(false);
    const running = order({ status: "approved", pricing_type: "tm" });
    expect(itemAddRule({ ...base, orderStatus: "approved", viewer: TC, rights: rights(TC, running) }).canAdd).toBe(true);
  });
  it("lets a Crew price only an order it was asked onto", () => {
    const co = order({});
    expect(itemAddRule({ ...base, viewer: FC, rights: rights(FC, co) }).canAdd).toBe(false);
    expect(itemAddRule({ ...base, viewer: FC, rights: rights(FC, co, { collaborators: [{ organization_id: "fc", status: "active" }] }) }).canAdd).toBe(true);
  });
  it("sends crew-priced items and a used-up maximum to the website, with the reason", () => {
    const co = order({ pricing_type: "nte", nte_cap: 1000 });
    expect(itemAddRule({ ...base, viewer: TC, rights: rights(TC, co), crewPriced: true })).toMatchObject({ canAdd: false, note: expect.stringContaining("crew's hours") });
    expect(itemAddRule({ ...base, viewer: TC, rights: rights(TC, co, { nteUsedPercent: 100 }) })).toMatchObject({ canAdd: false, note: expect.stringContaining("maximum") });
  });
  it("never offers a rejected item", () => {
    expect(itemAddRule({ ...base, itemRejected: true, viewer: TC, rights: rights(TC, order({})) }).canAdd).toBe(false);
  });
});

describe("phone: entries that are locked", () => {
  const entry = { id: "e", org_id: "tc", entered_by_role: "TC", is_actual_cost: false, entry_date: "2026-06-18", pricing_mode: "hourly", hours: 8, base_hourly_rate: 65, hourly_rate: 65, markup_percent: 0, line_total: 520 };
  it("can be changed while the order is a draft", () => {
    expect(pricingEntry(entry, { viewer: TC, rights: rights(TC, order({})), billed: false, review: null })).toMatchObject({ canEdit: true, lockNote: null, rate: 65, amount: 520 });
  });
  it("can't be changed once invoiced, sent on a fixed price, or derived from crew hours", () => {
    expect(pricingEntry(entry, { viewer: TC, rights: rights(TC, order({})), billed: true, review: null })).toMatchObject({ canEdit: false, lockNote: "On an invoice" });
    expect(pricingEntry(entry, { viewer: TC, rights: rights(TC, order({ status: "submitted" })), billed: false, review: null }).canEdit).toBe(false);
    expect(pricingEntry({ ...entry, crew_pricing_derived: true }, { viewer: TC, rights: rights(TC, order({})), billed: false, review: null })).toMatchObject({ canEdit: false, lockNote: "Priced from crew hours" });
  });
  it("never lets a company change another company's entry", () => {
    expect(pricingEntry({ ...entry, org_id: "other" }, { viewer: TC, rights: rights(TC, order({})), billed: false, review: null }).canEdit).toBe(false);
  });
});

describe("phone: marking an item completed", () => {
  const item = { id: "i", approval_status: "pending", completed_at: null };
  const priced = [{ co_line_item_id: "i", entered_by_role: "TC" as const, is_actual_cost: false, line_total: 500 }];
  const base = { orderStatus: "draft", acknowledged: false, view: "upstream" as const, crewSent: false };
  it("needs a price first, and says so", () => {
    expect(itemCompletionRule({ ...base, viewer: TC, item, entries: [] })).toEqual({ canComplete: false, canReopen: false, note: "Add a price to this item before marking it completed." });
    expect(itemCompletionRule({ ...base, viewer: TC, item, entries: priced }).canComplete).toBe(true);
  });
  it("is open to either company, without waiting for price approval", () => {
    expect(itemCompletionRule({ ...base, viewer: GC, item, entries: priced }).canComplete).toBe(true);
  });
  it("can be reopened until the whole order's completion is acknowledged", () => {
    const done = { ...item, completed_at: "2026-06-18T12:00:00Z" };
    expect(itemCompletionRule({ ...base, viewer: TC, item: done, entries: priced })).toMatchObject({ canComplete: false, canReopen: true });
    expect(itemCompletionRule({ ...base, acknowledged: true, viewer: TC, item: done, entries: priced }).canReopen).toBe(false);
  });
  it("is never offered on a rejected item or a withdrawn order", () => {
    expect(itemCompletionRule({ ...base, viewer: TC, item: { ...item, approval_status: "rejected" }, entries: priced })).toMatchObject({ canComplete: false, note: null });
    expect(itemCompletionRule({ ...base, orderStatus: "withdrawn", viewer: TC, item, entries: priced }).canComplete).toBe(false);
  });
});

describe("phone: the whole order's work", () => {
  const base = { openItems: 2, performerName: "IMIS" };
  it("lets the company doing fixed-price work start it, and complete it only once everything is priced", () => {
    const fresh = workRule({ ...base, viewer: TC, order: { status: "draft" }, pricingType: "fixed", pricingReady: false });
    expect(fresh).toMatchObject({ canStart: true, canComplete: false, asksDate: true, note: expect.stringContaining("Add a price to every active item") });
    const ready = workRule({ ...base, viewer: TC, order: { status: "draft", work_started_at: "2026-06-01" }, pricingType: "fixed", pricingReady: true });
    expect(ready).toMatchObject({ canStart: false, canComplete: true, confirm: expect.stringContaining("2 unfinished items will also be marked completed") });
  });
  it("only shows the paying company who updates it", () => {
    expect(workRule({ ...base, viewer: GC, order: { status: "approved" }, pricingType: "fixed", pricingReady: true })).toMatchObject({ canStart: false, canComplete: false, note: "IMIS updates this when the work is finished." });
  });
  it("lets completed fixed-price work be set back until it is acknowledged", () => {
    const done = { status: "approved", completed_at: "2026-06-18T12:00:00Z" };
    expect(workRule({ ...base, viewer: TC, order: done, pricingType: "fixed", pricingReady: true }).canReopen).toBe(true);
    expect(workRule({ ...base, viewer: TC, order: { ...done, completion_acknowledged_at: "2026-06-19T12:00:00Z" }, pricingType: "fixed", pricingReady: true }).canReopen).toBe(false);
  });
  it("closes out a running order only for the Subcontractor, once approved and priced, without a date", () => {
    const rule = (viewer: typeof TC, status: string, pricingReady = true) => workRule({ ...base, viewer, order: { status }, pricingType: "tm", pricingReady });
    expect(rule(TC, "approved")).toMatchObject({ canComplete: true, asksDate: false, completeLabel: "Close out entire order" });
    expect(rule(TC, "submitted").canComplete).toBe(false);
    expect(rule(FC, "approved").canComplete).toBe(false);
    expect(rule(TC, "approved", false)).toMatchObject({ canComplete: false, note: "Complete the order pricing before closing it out." });
  });
});

describe("phone: materials and equipment", () => {
  const co = order({});
  it("belong to the company that provides them", () => {
    expect(procurementRule({ viewer: TC, rights: rights(TC, co), responsible: "TC", what: "materials", responsibleName: "IMIS" })).toEqual({ canAdd: true, asksMarkup: true, note: null });
    expect(procurementRule({ viewer: TC, rights: rights(TC, co), responsible: "GC", what: "materials", responsibleName: "Haley Custom Homes" })).toEqual({
      canAdd: false,
      asksMarkup: true,
      note: "Haley Custom Homes provides materials on this order and enters them.",
    });
    expect(procurementRule({ viewer: GC, rights: rights(GC, co), responsible: "GC", what: "equipment", responsibleName: "Haley Custom Homes" })).toMatchObject({ canAdd: true, asksMarkup: false });
  });
  it("keep an equipment price locked once the order is sent, on a running order that still takes new rows", () => {
    const running = rights(TC, order({ status: "approved", pricing_type: "tm" }));
    expect(procurementRule({ viewer: TC, rights: running, responsible: "TC", what: "equipment", responsibleName: "IMIS" }).canAdd).toBe(true);
    expect(running.canEditExternal).toBe(false);
  });
  it("lock with the order", () => {
    expect(procurementRule({ viewer: TC, rights: rights(TC, order({ status: "approved" })), responsible: "TC", what: "materials", responsibleName: "IMIS" }).canAdd).toBe(false);
  });
});
