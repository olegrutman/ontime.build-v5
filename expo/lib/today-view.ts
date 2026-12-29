import type { GetHomeOutput } from "./api.gen";
import type { WaitingItem } from "./waiting";

const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** "OR" from "Oleg Rutman"; one letter from a single name; a dot-free fallback when there is none. */
export function initialsOf(name: string | null): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "•";
  const first = words[0]!.charAt(0);
  const last = words.length > 1 ? words[words.length - 1]!.charAt(0) : "";
  return (first + last).toUpperCase();
}

export interface NeedCardWords {
  title: string;
  detail: string;
  primary: "Approve" | "Review";
  second: "Open" | "Later";
  tone: "warn" | "good";
}

/**
 * A waiting item in the drawn card's words: an order reads "Approve change order" with Open and Approve; an invoice,
 * a Field Report or an invitation reads "Review …" with Later and Review. The order's own number moves to the line below.
 */
export function needCard(item: Pick<WaitingItem, "kind" | "title" | "projectName" | "fromCompany">): NeedCardWords {
  const where = [item.projectName, item.fromCompany].filter(Boolean);
  if (item.kind === "order") {
    const work = /^WO\b|^work order/i.test(item.title);
    const generic = /^(work|change) order$/i.test(item.title);
    return {
      title: work ? "Approve work order" : "Approve change order",
      detail: [generic ? null : item.title, ...where].filter(Boolean).join(" · "),
      primary: "Approve",
      second: "Open",
      tone: "warn",
    };
  }
  const title =
    item.kind === "invoice"
      ? item.title.replace(/^Invoice\b/, "Review invoice")
      : item.kind === "field_report"
        ? item.title.replace(/^Field Report\b/, "Review Field Report")
        : item.kind === "invite"
          ? "Review project invitation"
          : item.title;
  return { title, detail: where.join(" · "), primary: "Review", second: "Later", tone: item.kind === "invoice" ? "good" : "warn" };
}

export interface MoneyTile {
  label: string;
  value: string;
  note: string;
  tone: "good" | "warn" | "sub";
}

type Ledger = NonNullable<GetHomeOutput["overview"]>["ledger"];

/** The drawn money strip: owed to you, unbilled, you owe. Unbilled adds up the running projects' own figure. */
export function moneyTiles(ledger: Ledger, running: { money?: { unbilled: number } | null }[]): MoneyTile[] {
  const rows = ledger.flatMap((group) => group.rows);
  const amount = (label: string) => rows.find((row) => row.label === label)?.amount ?? null;
  const tiles: MoneyTile[] = [];
  const owed = amount("Owed to you");
  if (owed != null) tiles.push({ label: "Owed to you", value: whole.format(owed), note: owed > 0 ? "invoiced, not yet paid" : "nothing waiting", tone: "good" });
  const priced = running.filter((project) => project.money);
  if (priced.length > 0) {
    const unbilled = priced.reduce((sum, project) => sum + (project.money?.unbilled ?? 0), 0);
    tiles.push({ label: "Unbilled", value: whole.format(unbilled), note: unbilled > 0 ? "ready to invoice" : "all billed", tone: "warn" });
  }
  const owe = amount("You owe");
  if (owe != null) tiles.push({ label: "You owe", value: whole.format(owe), note: owe > 0 ? "invoices to pay" : "nothing due", tone: "sub" });
  return tiles;
}
