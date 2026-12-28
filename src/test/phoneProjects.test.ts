import { describe, expect, it } from "vitest";

import { alertPath } from "@/lib/api-schemas/alerts";
import { compareProjects, kindLabel, placeLabel, roleLabel, streetLabel } from "@/lib/api-schemas/projects";

describe("phone Projects: words people see", () => {
  it("names a company's part in full and never sends a code", () => {
    expect(roleLabel("GC")).toBe("General Contractor");
    expect(roleLabel("TC")).toBe("Subcontractor");
    expect(roleLabel("FC")).toBe("Crew");
    expect(roleLabel("SUPPLIER")).toBe("Supplier");
    expect(roleLabel("XYZ")).toBeNull();
    expect(roleLabel(null)).toBeNull();
  });
  it("turns saved type codes into words and keeps typed names", () => {
    expect(kindLabel("custom_home")).toBe("Custom home");
    expect(kindLabel("apartments_mf")).toBe("Apartments");
    expect(kindLabel("Remodel / T&M")).toBe("Remodel / T&M");
    expect(kindLabel("  ")).toBeNull();
  });
  it("builds the place and street from whatever is saved", () => {
    expect(placeLabel("Englewood", "CO")).toBe("Englewood, CO");
    expect(placeLabel(null, "CO")).toBe("CO");
    expect(placeLabel(" ", null)).toBeNull();
    expect(streetLabel({ street: "5120 Juniper Street" })).toBe("5120 Juniper Street");
    expect(streetLabel("12 Main St")).toBe("12 Main St");
    expect(streetLabel({})).toBeNull();
    expect(streetLabel(null)).toBeNull();
  });
});

describe("phone Projects: order", () => {
  const project = (name: string, status: string, updatedAt: string | null) => ({ name, status, updatedAt });
  it("lists running jobs first, then setup, then archived, newest activity first", () => {
    const sorted = [
      project("Old archive", "archived", "2026-12-20T00:00:00.000Z"),
      project("Setup", "setup", "2026-12-21T00:00:00.000Z"),
      project("Quiet job", "active", "2026-11-01T00:00:00.000Z"),
      project("Busy job", "active", "2026-12-27T00:00:00.000Z"),
      project("Paused", "on_hold", null),
    ].sort(compareProjects);
    expect(sorted.map((row) => row.name)).toEqual(["Busy job", "Quiet job", "Setup", "Paused", "Old archive"]);
  });
});

describe("phone Alerts: where an alert opens", () => {
  it("opens invitations and join requests on the dashboard, like the website", () => {
    expect(alertPath("PROJECT_INVITE", "/project/abc")).toBe("/dashboard");
    expect(alertPath("JOIN_REQUEST", "/org/team")).toBe("/dashboard");
  });
  it("opens the saved page, and never a link outside the site", () => {
    expect(alertPath("CO_SUBMITTED", "/project/abc/change-orders/1")).toBe("/project/abc/change-orders/1");
    expect(alertPath("CO_SUBMITTED", "")).toBe("/dashboard");
    expect(alertPath("CO_SUBMITTED", "https://elsewhere.example/x")).toBe("/dashboard");
    expect(alertPath("CO_SUBMITTED", "//elsewhere.example/x")).toBe("/dashboard");
  });
});
