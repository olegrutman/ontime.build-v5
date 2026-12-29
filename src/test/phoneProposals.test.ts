import { describe, expect, it } from "vitest";

import { proposalInput, proposalRow, savedProposalValues, startingProposalValues } from "@/lib/api-schemas/proposals";
import { outsideApprovalActivity, outsideApprovalSummary, outsideApproverLabel, outsideSendNote, outsideStatusWord } from "@/lib/coOutsideApproval";
import { type ProposalParties, type ProposalWithDetails, computeProposalTotals, defaultProposalScope, proposalRecipientId, proposalSaveProblem, proposalScopeWarning } from "@/lib/coProposals";

const party = (id: string, name: string, type: string) => ({ id, name, type, logo_url: null, address: { street: "1 Main St", city: "Denver", state: "CO", zip: "80203" }, phone: "303" });
const parties = (patch: Partial<ProposalParties> = {}): ProposalParties => ({
  issuer: party("tc", "IMIS, LLC", "TC"),
  recipients: [party("gc", "Haley Custom Homes", "GC")],
  owner: null,
  owner_email: null,
  site_address: "2195 Cherryville Rd",
  project_name: "2195 Cherryville Rd",
  ...patch,
});
const ok = { orderCount: 1, scopeType: "labor_only" as const, clientName: "", clientCompany: "Haley Custom Homes", parties: parties(), recipientId: "gc", orders: [{ org_id: "tc", assigned_to_org_id: "gc" }] };

describe("quotes: totals", () => {
  it("adds markup to the subtotal, then tax to both", () => {
    expect(computeProposalTotals([6100, 2100], 10, 5)).toEqual({ subtotal: 8200, markupAmount: 820, taxAmount: 451, total: 9471 });
  });
});

describe("quotes: what stops a save", () => {
  it("needs a work order, a scope answer and someone it is addressed to", () => {
    expect(proposalSaveProblem(ok)).toBeNull();
    expect(proposalSaveProblem({ ...ok, orderCount: 0 })).toBe("Add at least one work order to the proposal.");
    expect(proposalSaveProblem({ ...ok, scopeType: null })).toBe("Choose what this proposal includes: labor only, or materials and equipment too.");
    expect(proposalSaveProblem({ ...ok, clientCompany: " " })).toBe("Add the client name or company this quote is addressed to.");
  });
  it("needs a project contract that names who pays, unless a General Contractor writes it", () => {
    expect(proposalSaveProblem({ ...ok, parties: parties({ recipients: [] }) })).toBe("A project contract must identify the company that pays for this work.");
    expect(proposalSaveProblem({ ...ok, parties: null })).toBe("A project contract must identify the company that pays for this work.");
    expect(proposalSaveProblem({ ...ok, clientName: "Sarah Whitman", clientCompany: "", recipientId: null, parties: parties({ issuer: party("gc", "Haley", "GC"), recipients: [] }), orders: [] })).toBeNull();
  });
  it("needs the paying company chosen when there are several, and one paying company per quote", () => {
    const two = parties({ recipients: [party("gc", "Haley Custom Homes", "GC"), party("gc2", "Encompass", "GC")] });
    expect(proposalSaveProblem({ ...ok, parties: two, recipientId: null, clientCompany: "Someone else" })).toBe("Choose the paying company before creating the proposal.");
    expect(proposalSaveProblem({ ...ok, parties: two, orders: [{ org_id: "tc", assigned_to_org_id: "gc" }, { org_id: "tc", assigned_to_org_id: "gc2" }] })).toBe(
      "These work orders have different paying companies. Create a separate proposal for each recipient.",
    );
  });
  it("saves no paying company for a General Contractor and the only one for everyone else", () => {
    expect(proposalRecipientId(parties({ issuer: party("gc", "Haley", "GC") }), "x", "")).toBeNull();
    expect(proposalRecipientId(parties(), null, "")).toBe("gc");
  });
});

describe("quotes: what it includes", () => {
  it("defaults from what the work orders carry and warns when lines would be left off", () => {
    expect(defaultProposalScope({ materials: false, equipment: false })).toBe("labor_only");
    expect(defaultProposalScope({ materials: true, equipment: false })).toBe("labor_materials");
    expect(defaultProposalScope({ materials: true, equipment: true })).toBe("labor_materials_equipment");
    expect(proposalScopeWarning("labor_only", { materials: true, equipment: false })).toContain("labor only");
    expect(proposalScopeWarning("labor_materials", { materials: true, equipment: true })).toContain("does not include equipment");
    expect(proposalScopeWarning("labor_materials_equipment", { materials: true, equipment: true })).toBeNull();
  });
});

describe("quotes: the phone's answers", () => {
  it("start from the project's only paying company", () => {
    expect(startingProposalValues(parties())).toMatchObject({ recipientId: "gc", clientCompany: "Haley Custom Homes", clientAddress: "1 Main St, Denver, CO, 80203", clientPhone: "303", siteAddress: "2195 Cherryville Rd", validityDays: 30 });
  });
  it("are saved with the server's price for each work order, never one from the phone", () => {
    const values = { ...startingProposalValues(parties()), orderIds: ["b", "a"], scopeType: "labor_only" as const, milestones: [{ label: "Deposit", basis: "percent" as const, percent: 50, amount: 0 }, { label: "", basis: "amount" as const, percent: 0, amount: 0 }] };
    const input = proposalInput(values, parties(), new Map([["a", 100], ["b", 250.5]]));
    expect(input.items).toEqual([{ change_order_id: "b", amount: 250.5 }, { change_order_id: "a", amount: 100 }]);
    expect(input.recipient_org_id).toBe("gc");
    expect(input.milestones).toEqual([{ label: "Deposit", due_trigger: null, basis: "percent", percent: 50, amount: 0 }]);
  });
  it("list a saved quote as the website's card does and reopen it with its answers", () => {
    const saved = {
      id: "00000000-0000-4000-8000-000000000001", proposal_number: "PROP-12BA4AD9-001", status: "sent", title: "Kitchen", total: 9471, client_company: "", client_name: "Sarah",
      items: [{ change_order_id: "a" }, { change_order_id: "b" }], milestones: [{ label: "Deposit", due_trigger: null, basis: "percent", percent: 50, amount: 4735.5 }, { label: "Final", due_trigger: "On completion", basis: "amount", percent: 0, amount: 1000 }],
      validity_days: 45, markup_percent: 10, tax_percent: 5, recipient_org_id: null, scope_type: "labor_materials", show_wo_numbers: false,
    } as unknown as ProposalWithDetails;
    expect(proposalRow(saved)).toMatchObject({ statusLabel: "Sent", items: 2, client: "Sarah", schedule: "50% / $1,000.00", total: 9471, next: { status: "accepted", label: "Accepted" } });
    expect(proposalRow({ ...saved, status: "accepted" } as ProposalWithDetails).next).toBeNull();
    expect(savedProposalValues(saved)).toMatchObject({ orderIds: ["a", "b"], validityDays: 45, markupPercent: 10, taxPercent: 5, scopeType: "labor_materials", showNumbers: false });
  });
});

describe("outside approval wording", () => {
  it("names the approver by who is asking", () => {
    expect(outsideApproverLabel("GC", "owner")).toBe("Owner");
    expect(outsideApproverLabel("TC", "owner")).toBe("General contractor");
    expect(outsideApproverLabel("FC", "architect")).toBe("Owner or architect");
  });
  it("summarises declined before waiting before signed", () => {
    expect(outsideApprovalSummary("approved", "rejected")).toBe("Outside approval: declined");
    expect(outsideApprovalSummary("pending", "approved")).toBe("Outside approval: waiting");
    expect(outsideApprovalSummary("approved", "not_required")).toBe("Outside approval: signed");
    expect(outsideApprovalSummary("not_required", "not_required")).toBe("Outside approval: not sent");
    expect(outsideStatusWord("pending")).toBe("Waiting");
    expect(outsideStatusWord(null)).toBe("Not sent");
  });
  it("records whether the email went out and tells a Subcontractor what the sign-off does", () => {
    expect(outsideApprovalActivity("owner", "a@b.co", true)).toEqual({ action: "external_approval_sent", detail: "Sent for owner approval to a@b.co" });
    expect(outsideApprovalActivity("architect", "a@b.co", false).action).toBe("external_approval_link_created");
    expect(outsideSendNote("TC", "owner")).toContain("books this change against your contract");
    expect(outsideSendNote("GC", "owner")).not.toContain("books this change");
  });
});
