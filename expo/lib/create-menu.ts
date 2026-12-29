import type { AndroidSymbol, SFSymbol } from "expo-symbols";

import { sectionIcon } from "./project-sections";

export type CreateKey = "order" | "field-report" | "purchase-order" | "invoice" | "schedule-invoice" | "rfi" | "return";
export interface CreateAction {
  key: CreateKey;
  title: string;
  detail: string;
  icon: { sf: SFSymbol; android: AndroidSymbol };
}

/** What each list said the person may start on this project; a list that could not be read offers nothing. */
export interface CreateRights {
  order?: string | null | undefined;
  fieldReport?: { label: string; hasDraft: boolean } | null | undefined;
  purchaseOrder?: string | null | undefined;
  invoice?: string | null | undefined;
  scheduleInvoice?: string | null | undefined;
  rfi?: boolean | undefined;
  return?: boolean | undefined;
}

/** The create button's menu for one project: only what this person may start there, in the order people work. */
export function createActions(rights: CreateRights): CreateAction[] {
  const actions: CreateAction[] = [];
  if (rights.order) actions.push({ key: "order", title: rights.order, detail: "Describe the work or build it step by step", icon: sectionIcon("change-orders") });
  if (rights.fieldReport) {
    actions.push({
      key: "field-report",
      title: rights.fieldReport.hasDraft ? "Continue today's Field Report" : rights.fieldReport.label,
      detail: "Photos, a voice note and what happened today",
      icon: sectionIcon("daily-reports"),
    });
  }
  if (rights.purchaseOrder) actions.push({ key: "purchase-order", title: rights.purchaseOrder, detail: "Order materials from a supplier", icon: sectionIcon("purchase-orders") });
  if (rights.invoice) actions.push({ key: "invoice", title: rights.invoice, detail: "Bill approved work", icon: sectionIcon("invoices") });
  else if (rights.scheduleInvoice) actions.push({ key: "schedule-invoice", title: rights.scheduleInvoice, detail: "Bill against the Schedule of Values", icon: sectionIcon("invoices") });
  if (rights.rfi) actions.push({ key: "rfi", title: "New RFI", detail: "Ask a company on the project a question", icon: sectionIcon("rfis") });
  if (rights.return) actions.push({ key: "return", title: "Create Return", detail: "Send delivered material back", icon: sectionIcon("returns") });
  return actions;
}
