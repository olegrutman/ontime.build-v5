/** Short dollar amounts exactly as the website's dashboard prints them: $1.2M, $45.5K, $950. */
export function shortMoney(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(n % 1000 === 0 ? 0 : 1)}K`;
  return `$${n.toLocaleString("en-US")}`;
}

export function shortMoneySigned(n: number): string {
  return n >= 0 ? `+${shortMoney(n)}` : `-${shortMoney(Math.abs(n))}`;
}

export function signedPercent(n: number): string {
  return `${n >= 0 ? "+" : ""}${n}%`;
}
