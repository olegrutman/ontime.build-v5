import { expect, test } from "bun:test";

import { alertHref, pushState, pushWords } from "./alert-link";

const P = "11111111-2222-3333-4444-555555555555";
const X = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

test("a tapped alert opens the thing it is about", () => {
  expect(alertHref(`/project/${P}/change-orders/${X}`)).toBe(`/order/${X}`);
  expect(alertHref(`/project/${P}/invoices?invoice=${X}`)).toBe(`/invoice/${X}`);
  expect(alertHref(`/project/${P}/daily-reports?report=${X}`)).toBe(`/field-report/${X}`);
  expect(alertHref(`/purchase-orders/${X}`)).toBe(`/purchase-order/${X}`);
});

test("an alert about a section opens that section of the project", () => {
  expect(alertHref(`/project/${P}/daily-reports`)).toBe(`/field-reports/${P}`);
  expect(alertHref(`/project/${P}/daily-log`)).toBe(`/field-reports/${P}`);
  expect(alertHref(`/project/${P}/invoices`)).toBe(`/invoices/${P}`);
  expect(alertHref(`/project/${P}?tab=estimates`)).toBe(`/project/${P}`);
});

test("invitations and join requests open where they are answered", () => {
  expect(alertHref("/dashboard")).toBe("/");
  expect(alertHref("/org/team")).toBe("/company-team");
});

test("a page the app has no screen for, or a link that isn't a page of the site, opens nothing", () => {
  expect(alertHref("/supplier/estimates")).toBeNull();
  expect(alertHref(`/project/${P}/estimates`)).toBeNull();
  expect(alertHref("//evil.example/project")).toBeNull();
  expect(alertHref("https://evil.example")).toBeNull();
  expect(alertHref(`/project/${P}/invoices?invoice=not-an-id`)).toBe(`/invoices/${P}`);
  expect(alertHref(null)).toBeNull();
});

test("the phone row says what is true for this phone", () => {
  expect(pushState(false, "granted", "registered")).toBe("preview");
  expect(pushState(true, "undetermined", "idle")).toBe("ask");
  expect(pushState(true, "denied", "registered")).toBe("blocked");
  expect(pushState(true, "granted", "registered")).toBe("on");
  expect(pushState(true, "granted", "unavailable")).toBe("unavailable");
  expect(pushState(true, "granted", "failed")).toBe("failed");
  expect(pushWords("ask").action).toBe("Turn on");
  expect(pushWords("blocked").action).toBe("Open phone settings");
  expect(pushWords("on").action).toBeNull();
});
