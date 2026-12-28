import { fmt } from '@/lib/moneyShort';

/** Project and portfolio health rules, shared by the website's cards and the phone's server routes. */
export type HealthStatus = 'green' | 'amber' | 'red' | 'neutral';

export function computeHealthStatus(
  projectedMarginPct: number,
  cashPosition: number,
  pendingNetAtRisk: number,
  approvedNet: number,
  hasContract: boolean,
  /** False when no cost side is tracked yet — a 0% margin would be a lie. */
  marginKnown: boolean = true,
): HealthStatus {
  if (!hasContract) return 'neutral';
  if (!marginKnown) return 'neutral';
  // Red: thin margin or pending CO losses exceed approved gains
  if (projectedMarginPct < 5) return 'red';
  if (pendingNetAtRisk < 0 && Math.abs(pendingNetAtRisk) > Math.max(approvedNet, 0)) return 'red';
  // Amber: middling margin, or cash underwater
  if (projectedMarginPct < 20) return 'amber';
  if (cashPosition < 0) return 'amber';
  return 'green';
}

export function buildHealthSummary(opts: {
  projectedMarginPct: number;
  cashPosition: number;
  pendingNetAtRisk: number;
  approvedNet: number;
  hasContract: boolean;
  roleLabel: string;
  marginKnown?: boolean | undefined;
  isTM?: boolean | undefined;
}): string {
  const { projectedMarginPct, cashPosition, pendingNetAtRisk, hasContract, roleLabel, marginKnown = true, isTM = false } = opts;
  if (!hasContract && isTM) {
    return 'Approve a work order to see your projected margin and health.';
  }
  if (!hasContract) {
    const article = /^[aeiou]/i.test(roleLabel) ? 'an' : 'a';
    return `Set ${article} ${roleLabel} contract to see your projected margin and health.`;
  }
  const parts: string[] = [];
  if (!marginKnown) {
    parts.push('Contract in place, but no costs tracked yet — margin can\'t be projected.');
    if (cashPosition < 0) parts.push(`Cash position ${fmt(cashPosition)} — you've paid out more than collected.`);
    return parts.join(' ');
  }
  const pct = Math.round(projectedMarginPct);
  if (projectedMarginPct >= 20) parts.push(`Healthy ${pct}% projected margin.`);
  else if (projectedMarginPct >= 5) parts.push(`Margin tight at ${pct}% — watch costs.`);
  else parts.push(`Margin critical at ${pct}% — review pricing or costs.`);
  if (cashPosition < 0) parts.push(`Cash position ${fmt(cashPosition)} — you've paid out more than collected.`);
  if (pendingNetAtRisk < -1000) parts.push(`${fmt(Math.abs(pendingNetAtRisk))} at risk in pending COs.`);
  return parts.join(' ');
}

