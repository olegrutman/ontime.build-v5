import { z } from "zod/v4";

import { BASIS_LABEL, canonicalKpiCards, kpiHeadline, kpiPills, type CanonicalKpiExtras, type KpiPillType } from "@/lib/canonicalKpi";
import type { FieldOperationsAttention } from "@/lib/fieldOperations";
import type { ProjectLedger } from "@/lib/kpiLedger";
import { fmt } from "@/lib/moneyShort";
import type { OverviewWarning } from "@/lib/overviewWarnings";
import { buildHealthSummary, computeHealthStatus, type HealthStatus } from "@/lib/projectHealth";
import { projectNavGroups, type ProjectNavEntry } from "@/lib/projectNav";

import { FieldRow, Health } from "./home";

const Tone = z.enum(["green", "amber", "red", "neutral"]);

/** One of the Overview's money cards: the number, how it was worked out, and the lines behind it. */
export const OverviewCard = z.object({
  key: z.string(),
  label: z.string(),
  // The big number as the website prints it, or "Not set" when an input is missing.
  headline: z.string(),
  formula: z.string(),
  basis: z.string(),
  pills: z.array(z.object({ tone: Tone, text: z.string() })),
  rows: z.array(
    z.object({
      label: z.string(),
      value: z.string(),
      note: z.string().nullable(),
      // Shown for context, not counted in the card's number.
      excluded: z.boolean(),
      emphasis: z.boolean(),
    }),
  ),
  footnote: z.string().nullable(),
});

export const OverviewAttention = z.object({
  // Which flag this is, whatever its wording: lets the app leave out one its own rows already cover.
  key: z.string(),
  tone: Tone,
  title: z.string(),
  detail: z.string(),
  value: z.string(),
  pill: z.string(),
  // What a tap opens: the app's invoice list, or the website page for a section the app does not have yet.
  opens: z.enum(["invoices", "website"]),
  // A screen added after the first version: "orders", "purchase-orders". A version that has it opens it instead of the website.
  screen: z.string().nullable().optional(),
  url: z.string(),
  // The Field Report a field flag is about, when it names one.
  reportId: z.uuid().nullable().optional(),
});

export const OverviewMenuItem = z.object({
  key: z.string(),
  label: z.string(),
  // Things waiting in that section; 0 shows no badge.
  badge: z.number(),
  opens: z.enum(["overview", "invoices", "website"]),
  // A screen added after the first version: "orders", "purchase-orders". A version that has it opens it instead of the website.
  screen: z.string().nullable().optional(),
  url: z.string(),
});

export const ProjectOverview = z.object({
  project: z.object({
    id: z.uuid(),
    name: z.string(),
    address: z.string().nullable(),
    status: z.string(),
    kind: z.string().nullable(),
    // The mark beside an active project's name; null when the website shows none.
    headerHealth: z.enum(["healthy", "watch", "at_risk"]).nullable(),
    // True on a work-order (remodel / time and material) project, where orders are called Work Orders.
    workOrders: z.boolean(),
    url: z.string(),
  }),
  viewer: z.object({
    // General Contractor, Subcontractor, Crew or Supplier.
    kind: z.string(),
    company: z.string().nullable(),
  }),
  // A plain sentence above the numbers, such as a Crew's contract not being set yet.
  notice: z.string().nullable(),
  hero: z
    .object({
      health: Health,
      healthLabel: z.string(),
      // Null when the margin can't be projected yet.
      margin: z.number().nullable(),
      marginPct: z.number().nullable(),
      summary: z.string(),
      field: z.string().nullable(),
      stats: z.array(z.object({ label: z.string(), value: z.string(), tone: z.enum(["pos", "neg", "neutral"]) })),
      // What is invoiced of the revised contract, with what is left to bill and what is invoiced but not yet paid.
      // Null while the contract has no value. Absent from versions before the phone's project band used it.
      billing: z
        .object({ billed: z.number(), contract: z.number(), pct: z.number(), unbilled: z.number(), owed: z.number() })
        .nullable()
        .optional(),
    })
    .nullable(),
  attention: z.array(OverviewAttention),
  field: z
    .object({
      needsAttention: z.boolean(),
      updates: z.number(),
      // Null when no hours were reported today.
      hours: z.number().nullable(),
      blockers: z.number(),
      materials: z.number(),
      row: FieldRow,
    })
    .nullable(),
  cards: z.array(OverviewCard),
  menu: z.array(z.object({ title: z.string().nullable(), items: z.array(OverviewMenuItem) })),
  companies: z.array(z.object({ id: z.uuid(), name: z.string(), role: z.string().nullable(), isMine: z.boolean() })),
  // Rows under the money cards that open a screen of their own: "equipment" (the company's private equipment
  // costs) and "owner" (a General Contractor's owner price and owner billings). value is ready to print.
  more: z.array(z.object({ key: z.string(), title: z.string(), value: z.string(), detail: z.string() })),
});

const cents = (value: number) => Math.round(value * 100) / 100;

const HERO_LABEL: Record<HealthStatus, string> = { green: "Healthy", amber: "Watch", red: "At Risk", neutral: "Awaiting Data" };

/** Billed of the revised contract, what is left to bill, and what is invoiced but still unpaid. */
export function heroBilling(ledger: Pick<ProjectLedger, "revisedContract" | "billed" | "receivablesPendingAmount">) {
  const contract = ledger.revisedContract.value;
  if (!ledger.revisedContract.known || contract <= 0) return null;
  const billed = ledger.billed.value;
  return {
    billed: cents(billed),
    contract: cents(contract),
    pct: Math.max(0, Math.min(100, Math.round((billed / contract) * 100))),
    unbilled: cents(Math.max(0, contract - billed)),
    owed: cents(Math.max(0, ledger.receivablesPendingAmount)),
  };
}

/** The dark health card of a General Contractor's or Subcontractor's Overview, with the website's rules and wording. */
export function overviewHero(
  ledger: ProjectLedger,
  opts: { roleLabel: string; isTM: boolean; orderWord: "CO" | "WO"; field: string | null },
): NonNullable<z.input<typeof ProjectOverview>["hero"]> {
  const approvedNet = ledger.coNetMargin.value;
  const pendingNetAtRisk = ledger.pendingCONetAtRisk.value;
  const cashPosition = ledger.cashPosition.value;
  const hasContract = ledger.revisedContract.known;
  const marginKnown = ledger.forecastMargin.known;
  const health = computeHealthStatus(ledger.forecastMarginPct, cashPosition, pendingNetAtRisk, approvedNet, hasContract, marginKnown);
  return {
    health,
    healthLabel: HERO_LABEL[health],
    margin: marginKnown ? cents(ledger.forecastMargin.value) : null,
    marginPct: marginKnown ? Math.round(ledger.forecastMarginPct) : null,
    summary: buildHealthSummary({
      projectedMarginPct: ledger.forecastMarginPct, cashPosition, pendingNetAtRisk, approvedNet, hasContract,
      roleLabel: opts.roleLabel, marginKnown, isTM: opts.isTM,
    }),
    field: opts.field,
    billing: heroBilling(ledger),
    stats: [
      { label: "Cash Position", value: fmt(cashPosition), tone: cashPosition >= 0 ? "pos" : "neg" },
      { label: `Approved ${opts.orderWord} Net`, value: fmt(approvedNet), tone: approvedNet >= 0 ? "pos" : "neg" },
      { label: "Pending at Risk", value: fmt(pendingNetAtRisk), tone: pendingNetAtRisk >= 0 ? "neutral" : "neg" },
    ],
  };
}

// The website's pill colors in the phone's four tones; its blue and grey marks read as plain.
const PILL_TONE: Record<KpiPillType, z.input<typeof Tone>> = { pg: "green", pr: "red", pw: "amber", pa: "amber", pb: "neutral", pm: "neutral", pn: "neutral" };

/** The six money cards exactly as the website's Overview words them. */
export function overviewCards(ledger: ProjectLedger, extras: CanonicalKpiExtras): z.input<typeof OverviewCard>[] {
  return canonicalKpiCards(ledger, extras).map((card) => ({
    key: card.key,
    label: card.label,
    headline: kpiHeadline(card),
    formula: card.term.formula,
    basis: BASIS_LABEL[card.term.basis],
    pills: kpiPills(card).map((pill) => ({ tone: PILL_TONE[pill.type], text: pill.text })),
    rows: card.rows.map((row) => ({
      label: row.label,
      value: row.value,
      note: row.note ?? null,
      excluded: row.excluded ?? false,
      emphasis: row.emphasis ?? false,
    })),
    footnote: card.footnote ?? null,
  }));
}

const WARNING_TONE = { red: "red", yellow: "amber", blue: "neutral" } as const;

// Field Report flags carry no id of their own; their button word tells them apart.
const FIELD_KEY: Record<string, string> = { "Action Needed": "field-blocker", Review: "field-review", Submit: "field-draft", "New report": "field-missing" };

// Screens added after the first version; a version that has one opens it instead of the website.
const APP_SCREEN: Record<string, string> = { "change-orders": "orders", "purchase-orders": "purchase-orders", "daily-reports": "field-reports", reports: "reports", rfis: "rfis", team: "team", setup: "project-info", sov: "sov", returns: "returns" };

/** Field Report flags first, then the company's own, each pointed at the screen that handles it. */
export function overviewAttention(
  warnings: (OverviewWarning | FieldOperationsAttention)[],
  projectUrl: string,
): z.input<typeof OverviewAttention>[] {
  return warnings.map((warning) => ({
    key: "id" in warning ? warning.id : (FIELD_KEY[warning.pill] ?? "field"),
    tone: WARNING_TONE[warning.tone],
    title: warning.title,
    detail: warning.sub,
    value: warning.value,
    pill: warning.pill,
    opens: warning.tab.split("?")[0] === "invoices" ? ("invoices" as const) : ("website" as const),
    screen: APP_SCREEN[warning.tab.split("?")[0] ?? ""] ?? null,
    url: `${projectUrl}/${warning.tab}`,
    reportId: /report=([0-9a-f-]{36})/i.exec(warning.tab)?.[1] ?? null,
  }));
}

/** A plan switches a section off only by saying so; a feature the plan does not mention stays on. */
export function featureOn(features: { feature_key: string; enabled: boolean }[], key: string | undefined): boolean {
  if (!key) return true;
  return features.find((feature) => feature.feature_key === key)?.enabled ?? true;
}

// Sections that already have a screen in the app; the rest open the website until their phase.
const IN_APP: Record<string, "overview" | "invoices"> = { overview: "overview", invoices: "invoices" };

/** The website's project menu for this kind of company and project, without the sections its plan switches off. */
export function overviewMenu(
  opts: { isTM: boolean; isSupplier: boolean; isCrew: boolean },
  features: { feature_key: string; enabled: boolean }[],
  badges: Record<string, number>,
  projectUrl: string,
): z.input<typeof ProjectOverview>["menu"] {
  const nav = projectNavGroups(opts.isTM, opts.isSupplier, opts.isCrew);
  const item = (entry: ProjectNavEntry) => ({
    key: entry.key,
    label: entry.label,
    badge: badges[entry.route] ?? 0,
    opens: IN_APP[entry.key] ?? ("website" as const),
    screen: APP_SCREEN[entry.key] ?? null,
    url: `${projectUrl}/${entry.route}`,
  });
  const permitted = (items: ProjectNavEntry[]) => items.filter((entry) => featureOn(features, entry.featureKey)).map(item);
  return [
    ...nav.groups.map((group) => ({ title: group.label ?? null, items: permitted(group.items) })),
    { title: "More", items: permitted(nav.more) },
  ].filter((group) => group.items.length > 0);
}

/** Street, city, state and zip on one line, from an address saved as an object or as plain text. */
export function fullAddress(address: unknown, city: string | null, state: string | null, zip: string | null): string | null {
  if (address && typeof address === "object") {
    const a = address as Record<string, unknown>;
    const parts = [a["street"], a["city"], a["state"], a["zip"]].filter((part): part is string => typeof part === "string" && !!part.trim());
    if (parts.length) return parts.join(", ");
  }
  const parts = [typeof address === "string" ? address.trim() : null, city?.trim(), state?.trim(), zip?.trim()].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
