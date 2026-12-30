import { expect, test } from "bun:test";

import { FIELD_REPORT_GROUPS, fieldReportGroup, groupRows, hoursShort, markTone, orderCostLines, PURCHASE_ORDER_GROUPS, purchaseOrderGroup, RETURN_GROUPS, returnGroup, RFI_GROUPS, rfiGroup } from "./drawn-list";

test("what waits on the company is the first group, and every row sits in exactly one group", () => {
  const orders = [
    { id: "a", yourMove: false, status: "Delivered" },
    { id: "b", yourMove: true, status: "Pending Approval" },
    { id: "c", yourMove: false, status: "Ordered" },
    { id: "d", yourMove: false, status: "Finalized" },
  ];
  const groups = groupRows(orders, PURCHASE_ORDER_GROUPS, purchaseOrderGroup);
  expect(groups.map((group) => [group.title, group.data.map((order) => order.id)])).toEqual([
    ["Waiting on you", ["b"]],
    ["In progress", ["c"]],
    ["Delivered", ["a", "d"]],
  ]);
});

test("a group with nothing in it is left out", () => {
  expect(groupRows([{ yourMove: false, status: "Released" }], FIELD_REPORT_GROUPS, fieldReportGroup).map((group) => group.title)).toEqual(["Released"]);
  expect(groupRows([], RFI_GROUPS, rfiGroup)).toEqual([]);
});

test("Field Reports: a draft, one awaiting review and a released one each have their group", () => {
  expect(fieldReportGroup({ yourMove: false, status: "Draft" })).toBe("draft");
  expect(fieldReportGroup({ yourMove: false, status: "Awaiting review" })).toBe("review");
  expect(fieldReportGroup({ yourMove: false, status: "Reviewed" })).toBe("released");
  expect(fieldReportGroup({ yourMove: true, status: "Awaiting review" })).toBe("waiting");
});

test("RFIs: a voided one sits with closed, an unknown status reads as open", () => {
  expect(rfiGroup({ yourMove: false, status: "void" })).toBe("closed");
  expect(rfiGroup({ yourMove: false, status: "answered" })).toBe("answered");
  expect(rfiGroup({ yourMove: false, status: "something-new" })).toBe("open");
  expect(rfiGroup({ yourMove: true, status: "open" })).toBe("waiting");
});

test("returns group by how far along they are", () => {
  const groups = groupRows([{ status: "PRICED" }, { status: "DRAFT" }, { status: "REJECTED" }, { status: "CLOSED" }], RETURN_GROUPS, returnGroup);
  expect(groups.map((group) => [group.title, group.data.length])).toEqual([["Drafts", 1], ["In progress", 1], ["Closed", 2]]);
});

test("a waiting row is always amber; hours show only when reported", () => {
  expect(markTone(true, "green")).toBe("amber");
  expect(markTone(false, "green")).toBe("green");
  expect(hoursShort(7.5)).toBe("7.5 h");
  expect(hoursShort(0)).toBeNull();
});

test("the order's cost card totals labor, materials and equipment once each", () => {
  const lines = orderCostLines({
    items: [{ amount: 2000, hours: 20 }, { amount: 1200, hours: 12 }],
    sheet: { materialsBy: "You supply", equipmentBy: "Pacifico supplies", materials: [], equipment: [] },
    priceEntry: { materials: { rows: [{ amount: 1000 }, { amount: 250 }] }, equipment: { rows: [{ amount: 400 }] } },
  });
  expect(lines.map((line) => [line.title, line.detail, line.amount])).toEqual([
    ["Labor", "32 hrs · 2 items", 3200],
    ["Materials", "2 items · You supply", 1250],
    ["Equipment", "1 item · Pacifico supplies", 400],
  ]);
});

test("the cost card never invents a figure the company can't see, and drops empty lines", () => {
  const lines = orderCostLines({
    items: [{ amount: null, hours: null }],
    sheet: { materialsBy: "General Contractor supplies", equipmentBy: "", materials: [{}, {}], equipment: [] },
    priceEntry: null,
  });
  expect(lines).toEqual([
    { key: "labor", title: "Labor", detail: "1 item", amount: null },
    { key: "materials", title: "Materials", detail: "2 items · General Contractor supplies", amount: null },
  ]);
  expect(orderCostLines({ items: [], sheet: null })).toEqual([]);
});
