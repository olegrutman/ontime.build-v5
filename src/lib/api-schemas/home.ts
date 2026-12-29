import { z } from "zod/v4";

import { resolveProjectNextAction } from "@/components/dashboard/projects/projectNextAction";
import type { AttentionItem, FinancialSummary, ProjectFinancialDetail, RecentDoc } from "@/lib/dashboardData";
import { buildHealthSummary, computeHealthStatus, type HealthStatus } from "@/lib/projectHealth";

export const Health = z.enum(["green", "amber", "red", "neutral"]);

/** One line of the Home ledger: a label and a dollar amount, or a dash when the amount isn't known. */
export const LedgerRow = z.object({
  label: z.string(),
  amount: z.number().nullable(),
  // Signed amounts print with a leading + or -.
  signed: z.boolean(),
  tone: z.enum(["pos", "neg", "neutral", "muted"]),
  emphasis: z.boolean(),
});
export const LedgerGroup = z.object({ title: z.string(), rows: z.array(LedgerRow), footer: z.string() });

export const FieldRow = z.object({
  projectId: z.uuid(),
  projectName: z.string(),
  // The company that reports from the field, or "No reports yet".
  company: z.string(),
  status: z.string(),
  tone: z.enum(["attention", "done", "quiet"]),
  blocker: z.boolean(),
  // The last five days, oldest first.
  pulse: z.array(z.object({ date: z.string(), status: z.enum(["blocker", "pending", "released", "draft", "none"]) })),
  action: z.enum(["review", "continue_draft", "view_report", "new_report", "none"]),
  // The website page for that action.
  url: z.string(),
  // The report that action opens in the app; absent when it opens the project's Field Reports list.
  reportId: z.uuid().nullable().optional(),
});

export const Home = z.object({
  firstName: z.string().nullable(),
  company: z.object({ name: z.string(), kind: z.string() }).nullable(),
  counts: z.object({ active: z.number(), setup: z.number(), onHold: z.number(), attention: z.number() }),
  // The portfolio numbers; null for a Supplier, whose website Home is built on materials instead.
  overview: z
    .object({
      health: Health,
      healthLabel: z.string(),
      marginLabel: z.string(),
      // Null when no cost side is tracked, so no margin can be honestly shown.
      margin: z.number().nullable(),
      marginPct: z.number().nullable(),
      summary: z.string(),
      ledger: z.array(LedgerGroup),
    })
    .nullable(),
  fieldOperations: z
    .object({
      // Opens on its own only when a report needs someone.
      needsAttention: z.boolean(),
      reviews: z.number(),
      reportedToday: z.number(),
      activeProjects: z.number(),
      missingToday: z.number(),
      blockers: z.number(),
      // Null for a General Contractor, who writes no Field Reports.
      draftsToSubmit: z.number().nullable(),
      rows: z.array(FieldRow),
    })
    .nullable(),
});

export const ProjectMoney = z.object({
  health: Health,
  healthLabel: z.string(),
  // Billed so far against the contract; null while there is no contract value.
  progressPct: z.number().nullable(),
  contractLabel: z.string(),
  contract: z.number(),
  margin: z.number().nullable(),
  marginPct: z.number().nullable(),
  // Null for a Crew, which never sees upstream pricing as its cost.
  costLabel: z.string().nullable(),
  costs: z.number().nullable(),
  unbilled: z.number(),
});

export const ProjectNextAction = z.object({
  label: z.string(),
  tone: z.enum(["urgent", "normal", "neutral"]),
  // What a tap opens in the app; `id` is that order's, invoice's or project's id.
  opens: z.enum(["order", "invoice", "project"]),
  id: z.string(),
});

// Sums of cents-precise rows pick up binary noise; the phone prints what the ledger means.
const cents = (value: number) => Math.round(value * 100) / 100;

export type OrgType = "GC" | "TC" | "FC" | "SUPPLIER";

const HERO_LABEL: Record<HealthStatus, string> = { green: "On Track", amber: "Watch", red: "At Risk", neutral: "Awaiting Data" };
const CARD_LABEL: Record<HealthStatus, string> = { green: "On Track", amber: "Watch", red: "At Risk", neutral: "Setup" };

// Who pays and who is paid, per company kind, with full role names: role codes never reach a screen.
const ROLE_COPY: Record<"GC" | "TC" | "FC", { receivable: string; payable: string; contractLabel: string }> = {
  GC: { receivable: "owners", payable: "Subcontractors", contractLabel: "owner" },
  TC: { receivable: "General Contractors", payable: "crews & suppliers", contractLabel: "General Contractor" },
  FC: { receivable: "contractors", payable: "labor & expenses", contractLabel: "Contract" },
};

const CARD_COPY: Record<"GC" | "TC" | "FC", { contract: string; cost: string }> = {
  GC: { contract: "Owner Contract", cost: "Subs + Materials" },
  TC: { contract: "Contract", cost: "Crew + Materials" },
  FC: { contract: "Contract", cost: "Labor Cost" },
};

/** Projects the Home summary counts as running: the same cut each website dashboard makes. */
export function activeProjectCount(projects: { status: string }[], orgType: OrgType): number {
  const closed = orgType === "TC" ? ["archived"] : ["archived", "completed"];
  return projects.filter((project) => !closed.includes(project.status)).length;
}

export function statusCounts(projects: { status: string }[]) {
  return {
    active: projects.filter((p) => p.status === "active").length,
    setup: projects.filter((p) => p.status === "setup" || p.status === "draft").length,
    onHold: projects.filter((p) => p.status === "on_hold").length,
  };
}

/** The Home health line and its ledger, with the website's rules and wording. */
export function portfolioOverview(financials: FinancialSummary, orgType: "GC" | "TC" | "FC", activeCount: number): z.input<typeof Home>["overview"] {
  const copy = ROLE_COPY[orgType];
  const hasContract = financials.revisedRevenue > 0;
  // Crew revenue without a private cost budget is not a 100% profit forecast.
  const marginKnown = orgType !== "FC" || financials.revisedCosts > 0;
  const health = computeHealthStatus(
    financials.projectedMarginRevisedPct,
    financials.cashPosition,
    financials.coPendingNetAtRisk,
    financials.coApprovedNet,
    hasContract,
    marginKnown,
  );
  const summary = hasContract
    ? `${buildHealthSummary({
        projectedMarginPct: financials.projectedMarginRevisedPct,
        cashPosition: financials.cashPosition,
        pendingNetAtRisk: 0,
        approvedNet: financials.coApprovedNet,
        hasContract,
        roleLabel: copy.contractLabel,
        marginKnown,
      })} Across ${activeCount} active project${activeCount === 1 ? "" : "s"}.`
    : `Set up your first ${copy.contractLabel} contract to see portfolio health.`;
  const received = financials.receivedToDate ?? financials.paidToYou;
  const row = (label: string, amount: number, tone: "pos" | "neg" | "neutral" | "muted", extra: { signed?: boolean; emphasis?: boolean } = {}) => ({
    label,
    amount: cents(amount),
    tone,
    signed: extra.signed ?? false,
    emphasis: extra.emphasis ?? false,
  });
  return {
    health,
    healthLabel: HERO_LABEL[health],
    marginLabel: "Projected Portfolio Margin",
    margin: marginKnown ? cents(financials.projectedMarginRevised) : null,
    marginPct: marginKnown ? Math.round(financials.projectedMarginRevisedPct) : null,
    summary,
    ledger: [
      {
        title: "Portfolio",
        rows: [
          row(`Revised in (${copy.receivable})`, financials.revisedRevenue, "neutral", { emphasis: true }),
          row(`Revised out (${copy.payable})`, financials.revisedCosts, "muted"),
          row(
            `Change orders · ${financials.coApprovedCount} approved / ${financials.coPendingCount} pending`,
            financials.coApprovedNet,
            financials.coApprovedNet >= 0 ? "pos" : "neg",
            { signed: true },
          ),
        ],
        footer: "Original + approved change orders on both sides",
      },
      {
        title: "Cash flow",
        rows: [
          row(`Received from ${copy.receivable}`, received, received > 0 ? "pos" : "muted", { emphasis: true }),
          row(`Paid out to ${copy.payable}`, financials.paidByYou, financials.paidByYou > 0 ? "neg" : "muted"),
          row("Owed to you", financials.pendingInvoiced, financials.pendingInvoiced > 0 ? "neutral" : "muted"),
          row("You owe", financials.pendingToPay, financials.pendingToPay > 0 ? "neutral" : "muted"),
        ],
        footer: "Collected minus paid — working capital, not profit",
      },
    ],
  };
}

/** One project card's numbers, with the same rules as the website's project cards. */
export function projectMoney(
  project: { status: string; contractValue: number | null },
  pf: ProjectFinancialDetail | undefined,
  orgType: "GC" | "TC" | "FC",
): z.input<typeof ProjectMoney> {
  const revenue = pf?.revenue ?? project.contractValue ?? 0;
  const costs = pf?.costs ?? 0;
  const paidToYou = pf?.paidToYou ?? 0;
  const pendingToCollect = pf?.pendingToCollect ?? 0;
  const margin = revenue - costs;
  const marginPct = revenue > 0 ? (margin / revenue) * 100 : 0;
  const hasContract = revenue > 0;
  const marginKnown = orgType !== "FC" || costs > 0;
  const health = computeHealthStatus(marginPct, paidToYou - (pf?.paidByYou ?? 0), 0, 0, hasContract, marginKnown);
  const showMargin = project.status !== "setup" && marginKnown;
  const copy = CARD_COPY[orgType];
  return {
    health,
    healthLabel: CARD_LABEL[health],
    progressPct: hasContract ? Math.min(Math.round(((paidToYou + pendingToCollect) / revenue) * 100), 100) : null,
    contractLabel: copy.contract,
    contract: cents(revenue),
    margin: showMargin ? cents(margin) : null,
    marginPct: showMargin && hasContract ? Math.round(marginPct) : null,
    costLabel: orgType === "FC" ? null : copy.cost,
    costs: orgType === "FC" ? null : cents(costs),
    // Contract plus approved change orders, less everything already invoiced (paid or still waiting).
    unbilled: cents(Math.max(0, revenue + (pf?.approvedCORevenue ?? 0) - paidToYou - pendingToCollect)),
  };
}

/** The website card's next step, pointed at the phone screen that handles it. */
export function projectNextAction(projectId: string, docs: RecentDoc[], attention: AttentionItem[]): z.input<typeof ProjectNextAction> {
  const action = resolveProjectNextAction(projectId, docs, attention);
  const invoice = /[?&]invoice=([^&]+)/.exec(action.href)?.[1];
  const order = /\/change-orders\/([^/?]+)/.exec(action.href)?.[1];
  if (invoice) return { label: action.label, tone: action.tone, opens: "invoice", id: decodeURIComponent(invoice) };
  // Only an order this company must review has a phone screen; one waiting on someone else opens the project.
  if (order && action.orderReview === "required") return { label: action.label, tone: action.tone, opens: "order", id: order };
  return { label: action.label, tone: action.tone, opens: "project", id: projectId };
}
