const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatMoney(amount: number): string {
  return money.format(amount);
}

/** A typed markup as a number: "15", "15%", "12.5" and "12,5" all count; anything else is not a markup. */
export function parseMarkup(text: string): number | null {
  const cleaned = text.trim().replace(/%$/, "").trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return value <= 1000 ? value : null;
}

/** The owner price a markup gives, to the cent. */
export function priceWithMarkup(amount: number, markupPercent: number): number {
  return Math.round(amount * (1 + markupPercent / 100) * 100) / 100;
}
