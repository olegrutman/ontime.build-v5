import type { GetOrderOutput } from "./api.gen";
import { localDay, parsePaymentDate } from "./invoice-review";

export type Order = GetOrderOutput;
export type PriceEntry = NonNullable<Order["priceEntry"]>;
export type PricedItem = PriceEntry["items"][number];
export type Entry = PricedItem["entries"][number];
export type MaterialRow = PriceEntry["materials"]["rows"][number];
export type EquipmentRow = PriceEntry["equipment"]["rows"][number];

const cents = (value: number) => Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;

/**
 * A figure the way people type it: "65", "$1,250.50", "12,5", "8 hrs", "10%". Null for an empty field or
 * anything that is not a number.
 */
export function typedNumber(text: string): number | null {
  let cleaned = text.trim().replace(/^\$/, "").replace(/\s*(%|hrs?|hours?|h|\/hr)$/i, "").trim();
  if (!cleaned) return null;
  if (/^\d+,\d{1,2}$/.test(cleaned)) cleaned = cleaned.replace(",", ".");
  else cleaned = cleaned.replace(/,/g, "");
  if (!/^\d*\.?\d+$/.test(cleaned) && !/^\d+\.$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/** A saved number as the text of its field. */
export const fieldText = (value: number | null | undefined) => (value == null ? "" : String(value));

export interface LaborForm {
  flat: boolean;
  /** Hours come from workers × days × hours a day rather than one total. */
  crewMath: boolean;
  hours: string;
  workers: string;
  days: string;
  hoursPerDay: string;
  rate: string;
  amount: string;
  markup: string;
}

/** A new entry starts with the company's usual rate and markup; an edited one with exactly what was saved. */
export function startingLaborForm(labor: PriceEntry["labor"], entry?: Entry | null): LaborForm {
  if (entry) {
    return {
      flat: entry.mode !== "hourly",
      crewMath: entry.workers != null && entry.days != null && entry.hoursPerDay != null,
      hours: fieldText(entry.hours),
      workers: fieldText(entry.workers),
      days: fieldText(entry.days),
      hoursPerDay: fieldText(entry.hoursPerDay),
      rate: fieldText(entry.rate),
      amount: fieldText(entry.flat),
      markup: entry.markupPercent > 0 ? String(entry.markupPercent) : "",
    };
  }
  return {
    flat: labor.startsFlat,
    crewMath: false,
    hours: "",
    workers: "",
    days: "",
    hoursPerDay: "",
    rate: fieldText(labor.rate),
    amount: "",
    markup: fieldText(labor.markupPercent),
  };
}

/** The hours and billable total a form gives, worked out to the cent the way the save does. */
export function laborPreview(form: LaborForm, asksMarkup: boolean): { hours: number; markup: number; total: number } {
  const markup = asksMarkup ? (typedNumber(form.markup) ?? 0) : 0;
  if (form.flat) return { hours: 0, markup, total: cents((typedNumber(form.amount) ?? 0) * (1 + markup / 100)) };
  const workers = typedNumber(form.workers) ?? 0;
  const days = typedNumber(form.days) ?? 0;
  const perDay = typedNumber(form.hoursPerDay) ?? 0;
  const hours = form.crewMath ? (workers > 0 && days > 0 && perDay > 0 ? workers * days * perDay : 0) : (typedNumber(form.hours) ?? 0);
  const rate = cents((typedNumber(form.rate) ?? 0) * (1 + markup / 100));
  return { hours, markup, total: cents(hours * rate) };
}

export interface LaborFields {
  mode: "hourly" | "lump_sum";
  date: string;
  hours?: number;
  workers?: number;
  days?: number;
  hoursPerDay?: number;
  rate?: number;
  flat?: number;
  markupPercent?: number;
}

/** What to send for a form, or what is still missing, in the website form's words. */
export function laborRequest(form: LaborForm, asksMarkup: boolean, date: string | null): { problem: string } | { fields: LaborFields } {
  if (!date) return { problem: "Enter the date as month/day/year, such as 6/18/2026. It can't be after today." };
  const markupText = form.markup.trim();
  const markup = typedNumber(form.markup);
  if (asksMarkup && markupText && (markup === null || markup > 1000)) return { problem: "Enter your markup as a percent, such as 10." };
  const extra = asksMarkup && markup ? { markupPercent: markup } : {};
  if (form.flat) {
    const flat = typedNumber(form.amount);
    if (!flat || flat <= 0) return { problem: "Enter an amount greater than zero." };
    return { fields: { mode: "lump_sum", date, flat, ...extra } };
  }
  const rate = typedNumber(form.rate);
  if (form.crewMath) {
    const workers = typedNumber(form.workers);
    const days = typedNumber(form.days);
    const hoursPerDay = typedNumber(form.hoursPerDay);
    if (!workers || workers <= 0) return { problem: "Enter crew size." };
    if (!days || days <= 0) return { problem: "Enter days." };
    if (!hoursPerDay || hoursPerDay <= 0) return { problem: "Enter hours per day." };
    if (hoursPerDay > 24) return { problem: "Hours per day can't be more than 24." };
    if (!rate || rate <= 0) return { problem: "Enter an hourly rate greater than zero." };
    return { fields: { mode: "hourly", date, workers, days, hoursPerDay, rate, ...extra } };
  }
  const hours = typedNumber(form.hours);
  if (!hours || hours <= 0) return { problem: "Enter hours greater than zero." };
  if (!rate || rate <= 0) return { problem: "Enter an hourly rate greater than zero." };
  return { fields: { mode: "hourly", date, hours, rate, ...extra } };
}

export interface MaterialForm {
  description: string;
  quantity: string;
  unit: string;
  unitCost: string;
  markup: string;
}

export const materialTotal = (form: MaterialForm, asksMarkup: boolean) =>
  cents((typedNumber(form.quantity) ?? 0) * (typedNumber(form.unitCost) ?? 0) * (1 + (asksMarkup ? (typedNumber(form.markup) ?? 0) : 0) / 100));

export function materialRequest(
  form: MaterialForm,
  asksMarkup: boolean,
): { problem: string } | { fields: { description: string; quantity: number; unitCost?: number; markupPercent?: number } } {
  const description = form.description.trim();
  if (!description) return { problem: "Describe the material." };
  const quantity = typedNumber(form.quantity);
  if (!quantity || quantity <= 0) return { problem: "Enter a quantity greater than zero." };
  const costText = form.unitCost.trim();
  const unitCost = typedNumber(form.unitCost);
  if (costText && unitCost === null) return { problem: "Enter the unit cost as a number, such as 12.50." };
  const markup = typedNumber(form.markup);
  if (asksMarkup && form.markup.trim() && (markup === null || markup > 1000)) return { problem: "Enter your markup as a percent, such as 10." };
  return {
    fields: {
      description,
      quantity,
      ...(unitCost !== null ? { unitCost } : {}),
      ...(asksMarkup && markup ? { markupPercent: markup } : {}),
    },
  };
}

export interface EquipmentForm {
  description: string;
  duration: string;
  cost: string;
  markup: string;
}

export const equipmentTotal = (form: EquipmentForm, asksMarkup: boolean) =>
  cents((typedNumber(form.cost) ?? 0) * (1 + (asksMarkup ? (typedNumber(form.markup) ?? 0) : 0) / 100));

export function equipmentRequest(
  form: EquipmentForm,
  asksMarkup: boolean,
): { problem: string } | { fields: { description: string; cost: number; duration?: string; markupPercent?: number } } {
  const description = form.description.trim();
  if (!description) return { problem: "Name the equipment." };
  const cost = typedNumber(form.cost);
  if (!cost || cost <= 0) return { problem: "Enter a cost greater than zero." };
  const markup = typedNumber(form.markup);
  if (asksMarkup && form.markup.trim() && (markup === null || markup > 1000)) return { problem: "Enter your markup as a percent, such as 10." };
  const duration = form.duration.trim();
  return { fields: { description, cost, ...(duration ? { duration } : {}), ...(asksMarkup && markup ? { markupPercent: markup } : {}) } };
}

/** A day picked as "Today" or typed, as "2026-06-18"; null when the typed text is not a day up to today. */
export function pickedDay(onToday: boolean, text: string, now: Date = new Date()): string | null {
  const today = localDay(now);
  return onToday ? today : parsePaymentDate(text, today);
}

/** A saved day, "2026-06-18", the way people type it: "6/18/2026". */
export function typedDay(saved: string | null): string {
  const match = saved ? /^(\d{4})-(\d{2})-(\d{2})/.exec(saved) : null;
  return match ? `${Number(match[2])}/${Number(match[3])}/${match[1]}` : "";
}

// A change saved on a form screen, handed to the order screen so it shows at once when the person comes back.
const changed = new Map<string, Order>();
export const keepOrder = (order: Order) => void changed.set(order.id, order);
export function takeOrder(id: string): Order | null {
  const order = changed.get(id) ?? null;
  changed.delete(id);
  return order;
}

// The order the person is looking at, so a form opened from it has its fields at once instead of loading again.
const shown = new Map<string, Order>();
export const rememberOrder = (order: Order) => void shown.set(order.id, order);
export const recallOrder = (id: string): Order | null => shown.get(id) ?? null;
