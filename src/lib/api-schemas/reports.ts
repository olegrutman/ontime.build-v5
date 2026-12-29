import { z } from "zod/v4";

import {
  reportKpiProjectValue, reportMonths, validRemainingCost, type ReportKpiMetric, type ReportProject, type YearlyReport,
} from "@/lib/yearlyReporting";
import {
  FINISHING_AMOUNT_PROBLEM, REPORT_ACCESS, REPORT_BREAKDOWN_NOTE, REPORT_EMPTY, REPORT_HOW_TO_READ, REPORT_NO_AGREEMENT_NOTE, REPORT_PENDING_SWITCH,
  finishingBasisNote, finishingCostLines, finishingCostNote, finishingCostsAction, finishingEntryNote, finishingMissingNote, finishingSavedNote,
  remainingProfitDetail, remainingProfitExplainer, reportDifference, reportKpiCards, reportKpiIntro, reportKpiLabel, reportKpiProjectText,
  reportMismatch, reportMoney, reportProjectDetails, reportProjectSummary, reportStrip, reportUnknownNote,
} from "@/lib/yearlyReportView";

/** The phone's Reports screen: the website's yearly report for a company or one project, already worded and added up. */

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Line = z.object({ label: z.string(), value: z.string() });

export const ReportInput = z.object({
  start: Day,
  end: Day,
  // One project's report; absent for the whole company.
  projectId: z.uuid().optional(),
});

const Finishing = z.object({
  // The figure worked out from saved records, when the records support one.
  calculated: z.object({ status: z.string(), lines: z.array(Line), total: z.string(), note: z.string() }).nullable(),
  // Said in place of the calculation when there is none.
  missingNote: z.string().nullable(),
  // "Your own number is in use: $X, saved for…" when the company saved one.
  savedNote: z.string().nullable(),
  entryNote: z.string(),
  // What the form opens with: the company's saved amounts as plain numbers.
  saved: z.object({ cost: z.string(), pendingCost: z.string() }).nullable(),
  // The button that removes the saved number; absent when none is saved.
  removeLabel: z.string().nullable(),
});

const ReportProjectCard = z.object({
  id: z.uuid(),
  name: z.string(),
  summary: z.array(z.object({ key: z.string(), label: z.string(), value: z.string(), emphasis: z.boolean(), note: z.string().nullable() })),
  // "Add finishing costs" or "Add pending-order costs" when that is all the remaining profit is missing.
  gapAction: z.string().nullable(),
  mismatch: z.object({ title: z.string(), text: z.string(), rows: z.array(Line), footnote: z.string() }).nullable(),
  details: z.object({
    baselineNote: z.string().nullable(),
    comparisons: z.array(z.object({ key: z.string(), title: z.string(), note: z.string().nullable(), rows: z.array(Line) })),
    agreement: z.array(Line),
    footnote: z.string(),
  }),
  finishing: Finishing,
});

const Kpi = z.object({
  key: z.string(),
  label: z.string(),
  value: z.string(),
  subtitle: z.string(),
  note: z.string().nullable(),
  // The breakdown behind the headline.
  intro: z.string(),
  explainer: z.string().nullable(),
  column: z.string(),
  rows: z.array(
    z.object({
      projectId: z.uuid(),
      name: z.string(),
      value: z.string(),
      negative: z.boolean(),
      detail: z.string().nullable(),
      note: z.string().nullable(),
      // Opens that project's finishing costs.
      action: z.string().nullable(),
    }),
  ),
  total: z.string(),
  unknownNote: z.string().nullable(),
});

/** The report on one basis, with or without pending orders in the forecast. */
const ReportFigures = z.object({
  kpis: z.array(Kpi),
  strip: z.array(Line),
  chart: z
    .object({
      title: z.string(),
      incomeLabel: z.string(),
      costsLabel: z.string(),
      // Largest single bar, for scaling.
      max: z.number(),
      months: z.array(z.object({ month: z.string(), tick: z.string(), name: z.string(), income: z.number(), costs: z.number(), incomeText: z.string(), costsText: z.string() })),
    })
    .nullable(),
  projects: z.array(ReportProjectCard),
});

export const Report = z.object({
  company: z.string(),
  // "<Company> · Company report" or "· Project report".
  eyebrow: z.string(),
  projectName: z.string().nullable(),
  // Set when the person's account may not see financial reports; there are then no figures.
  access: z.object({ title: z.string(), text: z.string() }).nullable(),
  pendingSwitch: z.object({ label: z.string(), detail: z.string() }),
  breakdownNote: z.string(),
  emptyText: z.string().nullable(),
  howToRead: z.array(z.string()),
  // One calculation, worded every way the screen can show it, so Billed / Cash and the pending switch need no second
  // read: "Pending" adds work still waiting for approval to the forecast figures only.
  views: z.object({ billed: ReportFigures, billedPending: ReportFigures, cash: ReportFigures, cashPending: ReportFigures }).nullable(),
});

export const FinishingCostsInput = z.object({
  projectId: z.uuid(),
  // The report's end date the number is saved for.
  end: Day,
  cost: z.string().trim().max(20),
  pendingCost: z.string().trim().max(20).optional(),
});
export const FinishingCostsRemoveInput = z.object({ projectId: z.uuid() });
export const FinishingCostsSaved = z.object({ saved: z.boolean() });

/** What is wrong with typed finishing costs, in the website's words; null when they can be saved. */
export function finishingCostsProblem(cost: string, pendingCost: string | undefined): string | null {
  return !validRemainingCost(cost) || (!!pendingCost && !validRemainingCost(pendingCost)) ? FINISHING_AMOUNT_PROBLEM : null;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function finishing(row: ReportProject, end: string): z.input<typeof Finishing> {
  const saved = row.remaining_cost_source === "saved";
  const parts = row.auto_cost_parts ?? null;
  return {
    calculated: parts
      ? {
          status: saved ? "Not in use" : "In use",
          lines: finishingCostLines(parts).map((line) => ({ label: line.label, value: reportMoney(line.value) })),
          total: reportMoney(row.auto_remaining_cost ?? 0),
          note: finishingBasisNote(parts),
        }
      : null,
    missingNote: parts ? null : finishingMissingNote(row),
    savedNote: saved ? `Your own number is in use: ${reportMoney(row.remaining_cost ?? 0)}${finishingSavedNote(row)}` : null,
    entryNote: finishingEntryNote(end),
    saved: saved && row.remaining_cost != null ? { cost: String(row.remaining_cost), pendingCost: row.pending_cost != null ? String(row.pending_cost) : "" } : null,
    removeLabel: saved ? (parts ? "Use calculated amount" : "Remove my number") : null,
  };
}

function projectCard(row: ReportProject, cash: boolean, pending: boolean, end: string): z.input<typeof ReportProjectCard> {
  const details = reportProjectDetails(row, cash);
  const mismatch = reportMismatch(row);
  const action = finishingCostsAction(row, pending);
  return {
    id: row.id,
    name: row.name,
    summary: reportProjectSummary(row, cash, pending).map((item) => ({
      key: item.key,
      label: item.label,
      value: item.key === "remaining-profit" ? reportKpiProjectText(row, "remaining-profit", cash, pending) : reportMoney(item.value),
      emphasis: item.emphasize,
      note: item.key === "remaining-profit" ? finishingCostNote(row) : null,
    })),
    gapAction: action === "View finishing costs" || row.remaining == null ? null : action,
    mismatch: mismatch ? { ...mismatch, rows: mismatch.rows.map(([label, value]) => ({ label, value })) } : null,
    details: {
      baselineNote: details.baselineNote,
      comparisons: details.comparisons.map((item) => ({
        key: item.key,
        title: item.originalLabel,
        note: item.key === "cost" ? details.costNote : item.key === "profit" ? details.profitNote : null,
        rows: [
          { label: details.planColumn, value: reportMoney(item.original) },
          { label: `${item.actualLabel} · selected period`, value: reportMoney(item.actual) },
          { label: details.varianceColumn, value: reportDifference(item.variance) },
        ],
      })),
      agreement: [
        { label: "Approved agreement · current", value: reportMoney(row.approved_value) },
        { label: "Pending proposals · not approved", value: reportMoney(row.pending_value) },
      ],
      footnote: details.footnote,
    },
    finishing: finishing(row, end),
  };
}

function figures(report: YearlyReport, start: string, end: string, cash: boolean, pending: boolean): z.input<typeof ReportFigures> {
  const projects = report.projects;
  const months = reportMonths(start, end, report.monthly, cash);
  return {
    kpis: reportKpiCards(projects, cash, pending).map((card) => {
      const metric: ReportKpiMetric = card.metric;
      const values = projects.map((project) => ({ project, value: reportKpiProjectValue(project, metric, cash, pending) }));
      const unknown = values.filter((row) => row.value === null).length;
      const profit = metric === "remaining-profit";
      return {
        key: metric,
        label: card.label,
        value: card.text,
        subtitle: card.subtitle,
        note: card.suffix ?? null,
        intro: reportKpiIntro(projects.length),
        explainer: profit ? remainingProfitExplainer(pending) : null,
        column: reportKpiLabel(metric, cash, pending),
        rows: values.map(({ project, value }) => ({
          projectId: project.id,
          name: project.name,
          value: reportKpiProjectText(project, metric, cash, pending),
          negative: value !== null && value < 0,
          detail: profit ? remainingProfitDetail(project, pending) : null,
          note: profit && project.remaining == null ? REPORT_NO_AGREEMENT_NOTE : null,
          action: profit && project.remaining != null ? finishingCostsAction(project, pending) : null,
        })),
        total: reportMoney(values.reduce((total, row) => total + (row.value ?? 0), 0)),
        unknownNote: unknown > 0 ? reportUnknownNote(unknown) : null,
      };
    }),
    strip: reportStrip(projects, cash, pending).map((item) => ({ label: item.label, value: reportMoney(item.value) })),
    chart: projects.length
      ? {
          title: cash ? "Monthly confirmed cash" : "Monthly billing & recorded costs",
          incomeLabel: cash ? "Collected" : "Billed",
          costsLabel: cash ? "Paid out" : "Recorded costs",
          max: Math.max(0, ...months.flatMap((month) => [month.income, month.costs])),
          months: months.map((month) => ({
            month: month.month,
            tick: month.month.slice(5),
            name: `${MONTHS[Number(month.month.slice(5)) - 1] ?? month.month} ${month.month.slice(0, 4)}`,
            income: month.income,
            costs: month.costs,
            incomeText: reportMoney(month.income),
            costsText: reportMoney(month.costs),
          })),
        }
      : null,
    projects: projects.map((row) => projectCard(row, cash, pending, end)),
  };
}

/** The report in the website's words for one company and period, on both bases, with and without pending orders. */
export function reportView(
  report: YearlyReport | null,
  opts: { company: string; start: string; end: string; projectId?: string | undefined },
): z.input<typeof Report> {
  const head = {
    company: opts.company,
    eyebrow: `${opts.company} · ${opts.projectId ? "Project report" : "Company report"}`,
    pendingSwitch: REPORT_PENDING_SWITCH,
    breakdownNote: REPORT_BREAKDOWN_NOTE,
    howToRead: REPORT_HOW_TO_READ,
  };
  if (!report) return { ...head, projectName: null, access: REPORT_ACCESS, emptyText: null, views: null };
  const view = (cash: boolean, pending: boolean) => figures(report, opts.start, opts.end, cash, pending);
  return {
    ...head,
    projectName: opts.projectId ? (report.projects[0]?.name ?? null) : null,
    access: null,
    emptyText: report.projects.length ? null : REPORT_EMPTY,
    views: { billed: view(false, false), billedPending: view(false, true), cash: view(true, false), cashPending: view(true, true) },
  };
}
