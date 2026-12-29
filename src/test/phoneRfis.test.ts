import { describe, expect, it } from "vitest";

import { ProjectInfo, projectInfoView, ProjectTeam, projectTeamView } from "@/lib/api-schemas/project-info";
import { rfiDueProblem, rfiFilters, RfiRow, rfiRow } from "@/lib/api-schemas/rfis";
import { filterRfis, isRFIBlocking, rfiRights } from "@/lib/rfiView";

const MINE = "11111111-1111-4111-8111-111111111111";
const GC = "22222222-2222-4222-8222-222222222222";
const CREW = "33333333-3333-4333-8333-333333333333";
const names = (id: string | null) => ({ [MINE]: "IMIS, LLC", [GC]: "Haley Custom Homes", [CREW]: "Pacifico Builders" })[id ?? ""] ?? null;
const rfi = (over: Partial<Parameters<typeof rfiRow>[0]> = {}) => ({
  id: "44444444-4444-4444-8444-444444444444", rfi_number: "RFI-001", title: "Beam size", question: "Which beam at the garage?", status: "open", urgency: "normal",
  submitted_by_org_id: MINE, submitted_to_org_id: GC, due_date: null, ...over,
});

describe("the phone's RFIs", () => {
  it("only the company the question was sent to answers it, and only while it is open", () => {
    expect(rfiRights(rfi(), [GC]).canAnswer).toBe(true);
    expect(rfiRights(rfi(), [MINE]).canAnswer).toBe(false);
    expect(rfiRights(rfi({ status: "answered" }), [GC]).canAnswer).toBe(false);
    expect(rfiRights(rfi({ submitted_to_org_id: null }), [null]).canAnswer).toBe(false);
  });

  it("an answered RFI can be closed and an open one voided, never the other way round", () => {
    expect(rfiRights(rfi(), [MINE])).toMatchObject({ canClose: false, canVoid: true });
    expect(rfiRights(rfi({ status: "answered" }), [MINE])).toMatchObject({ canClose: true, canVoid: false });
    expect(rfiRights(rfi({ status: "closed" }), [GC])).toEqual({ canAnswer: false, canClose: false, canVoid: false });
    expect(rfiRights(rfi({ status: "void" }), [GC])).toEqual({ canAnswer: false, canClose: false, canVoid: false });
  });

  it("a card carries the website's words and marks the receiving company's move", () => {
    const asked = RfiRow.parse(rfiRow(rfi({ urgency: "critical", due_date: "2026-06-18" }), [MINE], names));
    expect(asked).toMatchObject({ number: "RFI-001", statusLabel: "Open", tone: "amber", urgencyLabel: "Critical", fromCompany: "IMIS, LLC", toCompany: "Haley Custom Homes", dueDate: "2026-06-18", yourMove: false });
    expect(rfiRow(rfi(), [GC], names)).toMatchObject({ urgencyLabel: null, yourMove: true });
    expect(rfiRow(rfi({ status: "void" }), [GC], names)).toMatchObject({ statusLabel: "Void", tone: "red", yourMove: false });
    expect(rfiRow(rfi({ status: "answered" }), [GC], names)).toMatchObject({ statusLabel: "Answered", tone: "green" });
  });

  it("the tabs count All, Open, Answered and Closed; a voided RFI is counted only under All", () => {
    const all = [rfi(), rfi({ status: "answered" }), rfi({ status: "closed" }), rfi({ status: "void" })];
    expect(rfiFilters(all).map((tab) => [tab.label, tab.count])).toEqual([["All", 4], ["Open", 1], ["Answered", 1], ["Closed", 1]]);
    expect(filterRfis(all, "ALL", "")).toHaveLength(4);
    expect(filterRfis(all, "open", "rfi-001")).toHaveLength(1);
    expect(filterRfis(all, "open", "window")).toHaveLength(0);
  });

  it("a due date must be a real day; none is fine", () => {
    expect(rfiDueProblem(null)).toBeNull();
    expect(rfiDueProblem("2026-06-18")).toBeNull();
    expect(rfiDueProblem("2026-02-30")).toBe("Choose a real due date.");
    expect(rfiDueProblem("June 18")).toBe("Choose a real due date.");
  });

  it("a linked order stays blocked until the RFI is answered or closed", () => {
    expect(["open", "void", undefined].map(isRFIBlocking)).toEqual([true, true, true]);
    expect(["answered", "closed"].map(isRFIBlocking)).toEqual([false, false]);
  });
});

const project = {
  created_by: "u1", name: "Barn", status: "active", contract_mode: "fixed", project_type: "custom_home", build_type: "new_construction", start_date: null,
  address: { street: "247 Clutch" }, city: "Englewood", state: "CO", zip: "80023", description: null, setup_completion_required: false,
  sales_tax_rate: 8, tax_jurisdiction_label: null, labor_taxable: false, retainage_percent: 10, owner_approval_threshold: 5000,
};
const scope = { home_type: "custom_home", stories: 1, floors: null, total_sqft: null, foundation_type: null, fascia_included: true, fascia_soffit_material: null };
const contract = (over: Record<string, unknown>) => ({
  id: "c1", from_org_id: MINE, to_org_id: GC, from_role: "Subcontractor", to_role: "General Contractor", contract_sum: 50380, retainage_percent: 0,
  from_org: { name: "IMIS, LLC" }, to_org: { name: "Haley Custom Homes" }, ...over,
});
const contracts = [contract({}), contract({ id: "c2", from_org_id: CREW, to_org_id: MINE, from_role: "Crew", to_role: "Subcontractor", contract_sum: 15000, from_org: { name: "Pacifico Builders" }, to_org: { name: "IMIS, LLC" } })];
const team = [{ invited_org_name: "Haley Custom Homes", role: "General Contractor", status: "Accepted" }, { invited_org_name: "IMIS, LLC", role: "Subcontractor", status: "Accepted" }, { invited_org_name: null, role: "Crew", status: "Invited" }];
const info = (orgId: string | undefined, orgType: string | undefined, userId = "u1", over: Record<string, unknown> = {}) =>
  ProjectInfo.omit({ project: true, url: true }).parse(projectInfoView({ project: { ...project, ...over }, scope, contracts, team, orgId, orgType, userId }));
const card = (view: ReturnType<typeof info>, title: string) => view.cards.find((entry) => entry.title === title)!;

describe("the phone's Project Info", () => {
  it("opens with the website's header: place, marks and the six figures", () => {
    const view = info(MINE, "TC");
    expect(view.location).toBe("247 Clutch, Englewood, CO, 80023");
    expect(view.tags).toEqual([{ label: "Active", isStatus: true }, { label: "Fixed Price", isStatus: false }, { label: "Custom Home", isStatus: false }, { label: "New Construction", isStatus: false }]);
    expect(view.stats.map((stat) => [stat.label, stat.value])).toEqual([
      ["Your contract", "$50,380"], ["Building", "Custom Home · 1 story"], ["Size", "—"], ["Start", "—"], ["Team", "3 companies"], ["Info complete", "41%"],
    ]);
  });

  it("lists filled fields, counts them, and names the missing ones", () => {
    const details = card(info(MINE, "TC"), "Project Details");
    expect(details.count).toBe("9/11 filled");
    expect(details.rows.slice(0, 3)).toEqual([{ label: "Name", value: "Barn" }, { label: "Status", value: "Active" }, { label: "Contract Mode", value: "Fixed Price" }]);
    expect(details.missing).toEqual(["Start Date", "Description"]);
    expect(card(info(MINE, "TC"), "Financial Settings").rows).toEqual([{ label: "Sales Tax", value: "8%" }, { label: "Labor Taxable", value: "No" }]);
    expect(card(info(MINE, "TC"), "Building Info").count).toBe("2/18 filled");
    const features = card(info(MINE, "TC"), "Building Features");
    expect(features.count).toBe("1 of 12 included");
    expect(features.chips.filter((chip) => chip.on).map((chip) => chip.label)).toEqual(["Fascia"]);
  });

  it("shows each company only its own agreements and its own contract figure", () => {
    const sub = info(MINE, "TC");
    expect(card(sub, "Contracts")).toMatchObject({ count: "2 agreements" });
    expect(card(sub, "Contracts").rows.filter((row) => row.label !== "Retainage")).toEqual([
      { label: "IMIS, LLC → Haley Custom Homes", value: "$50,380" }, { label: "Pacifico Builders → IMIS, LLC", value: "$15,000" },
    ]);
    const crew = info(CREW, "FC", "u9");
    expect(crew.stats[0]).toMatchObject({ label: "Your contract", value: "$15,000" });
    expect(card(crew, "Contracts").rows.map((row) => row.value)).toEqual(["$15,000", "0%"]);
    expect(JSON.stringify(crew)).not.toContain("50,380");
    const outsider = info(undefined, undefined, "u9");
    expect(outsider.stats[0]!.value).toBe("—");
    expect(card(outsider, "Contracts")).toMatchObject({ count: "0 agreements", empty: "No agreements recorded for your company.", rows: [] });
  });

  it("retainage, mobilization, markup visibility and approvals are the General Contractor's alone", () => {
    const gc = info(GC, "GC", "u9");
    expect(gc.stats[0]!.label).toBe("Owner contract");
    expect(card(gc, "Financial Settings").rows.map((row) => row.label)).toEqual(["Sales Tax", "Labor Taxable", "Retainage", "Mobilization", "Markup Visibility"]);
    expect(card(gc, "Approvals & Compliance").rows[0]).toEqual({ label: "Owner Threshold", value: "$5,000.00" });
    const sub = info(MINE, "TC");
    expect(sub.cards.some((entry) => entry.title === "Approvals & Compliance")).toBe(false);
    expect(JSON.stringify(sub)).not.toContain("5,000.00");
  });

  it("only the creator is told the page is theirs to manage", () => {
    expect(info(MINE, "TC", "u1").subtitle).toBe("Project creator");
    expect(info(MINE, "TC", "u2").subtitle).toBe("Read-only · Project details are managed by the creator");
  });

  it("the team card names each company with its role and whether it has answered", () => {
    expect(card(info(MINE, "TC"), "Team").rows).toEqual([
      { label: "Haley Custom Homes", value: "General Contractor · Accepted" }, { label: "IMIS, LLC", value: "Subcontractor · Accepted" }, { label: "—", value: "Crew · Invited" },
    ]);
  });
});

describe("the phone's project Team", () => {
  const team = [
    { id: "55555555-5555-4555-8555-555555555551", role: "General Contractor", invited_org_name: "Haley Custom Homes", status: "Accepted" },
    { id: "55555555-5555-4555-8555-555555555552", role: "Crew", invited_org_name: null, status: "Invited" },
  ];
  const view = (type: string | null) => ProjectTeam.omit({ project: true, url: true }).parse(projectTeamView(team, "GC", "ABC Supply", type));

  it("counts who has answered and marks the company that provides materials", () => {
    const seen = view("TC");
    expect(seen.subtitle).toBe("1/2 accepted");
    expect(seen.members.map((member) => [member.name, member.invited, member.carriesMaterials])).toEqual([["Haley Custom Homes", false, true], ["Unknown", true, false]]);
    expect(seen.materials).toBe("Materials: General Contractor");
    expect(seen.supplier).toBe("ABC Supply");
    expect(projectTeamView(team.slice(0, 1), null, null, "TC")).toMatchObject({ subtitle: "1 member", materials: null });
  });

  it("only a General Contractor or Subcontractor resends, and only an unanswered invitation", () => {
    expect(view("TC").members.map((member) => member.canResend)).toEqual([false, true]);
    expect(view("GC").members.map((member) => member.canResend)).toEqual([false, true]);
    expect(view("FC").members.map((member) => member.canResend)).toEqual([false, false]);
    expect(view("SUPPLIER").members.map((member) => member.canResend)).toEqual([false, false]);
    expect(view(null).members.map((member) => member.canResend)).toEqual([false, false]);
  });
});
