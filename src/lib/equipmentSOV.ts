export type EquipmentResponsibility = 'GC' | 'TC' | 'FC';

export interface EquipmentSOVLineShape {
  lineNumber: number;
  description: string;
  phase: string;
  amount: number;
  suggested_pct: number;
  status: 'draft';
  conditionalKey: string | null;
  byOthers?: boolean | undefined;
  byOthersReason?: string | undefined;
  line_category?: 'work' | 'equipment' | undefined;
}

export interface EquipmentSOVOptions {
  fromRole: string;
  toRole: string;
  responsibility?: unknown;
  contractValue: number;
  equipmentBudget?: unknown;
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function normalizeEquipmentResponsibility(value: unknown): EquipmentResponsibility | null {
  if (!value) return null;
  const normalized = String(value).toLowerCase().replace(/[^a-z]/g, '');
  if (normalized === 'gc' || normalized.includes('generalcontractor')) return 'GC';
  if (normalized === 'tc' || normalized.includes('subcontractor') || normalized.includes('tradecontractor')) return 'TC';
  if (normalized === 'fc' || normalized.includes('fieldcrew') || normalized === 'crew') return 'FC';
  return null;
}

function roleCode(role: string): EquipmentResponsibility | null {
  return normalizeEquipmentResponsibility(role);
}

/** The company billing under an Owner → GC contract is the GC, not the external Owner. */
export function contractEquipmentRole(fromRole: string, toRole: string): EquipmentResponsibility | null {
  return fromRole.trim().toLowerCase() === 'owner' ? roleCode(toRole) : roleCode(fromRole);
}

export function contractCarriesEquipment(
  fromRole: string,
  toRole: string,
  responsibility: unknown,
): boolean {
  const responsible = normalizeEquipmentResponsibility(responsibility);
  return !!responsible && contractEquipmentRole(fromRole, toRole) === responsible;
}

/**
 * Adds one equipment line to a responsible company's SOV. A positive equipment
 * budget is carved out of the other active lines; zero leaves their allocations
 * untouched. Ghost/by-others lines never receive an allocation.
 */
export function withEquipmentSOVLine<T extends EquipmentSOVLineShape>(
  lines: T[],
  options: EquipmentSOVOptions,
): T[] {
  if (!contractCarriesEquipment(options.fromRole, options.toRole, options.responsibility)) return lines;
  if (lines.some(line => line.line_category === 'equipment')) return lines;

  const contractValue = Math.max(0, round2(Number(options.contractValue) || 0));
  const requestedBudget = Math.max(0, round2(Number(options.equipmentBudget) || 0));
  const equipmentAmount = Math.min(requestedBudget, contractValue);
  const equipmentPct = contractValue > 0
    ? round2((equipmentAmount / contractValue) * 100)
    : 0;
  const workLines = lines.filter(line => !line.byOthers && line.line_category !== 'equipment');
  const ghostLines = lines.filter(line => line.byOthers);

  let allocatedWork = workLines.map(line => ({ ...line, line_category: 'work' as const }));
  if (equipmentAmount > 0 && contractValue > 0) {
    const workPctTotal = workLines.reduce((sum, line) => sum + (line.suggested_pct || 0), 0);
    const workAmountTotal = workLines.reduce((sum, line) => sum + (line.amount || 0), 0);
    const remainingPct = round2(100 - equipmentPct);
    const remainingAmount = round2(contractValue - equipmentAmount);
    let runningPct = 0;
    let runningAmount = 0;

    allocatedWork = workLines.map((line, index) => {
      const isLast = index === workLines.length - 1;
      let pct = isLast
        ? round2(remainingPct - runningPct)
        : workPctTotal > 0
          ? round2(((line.suggested_pct || 0) / workPctTotal) * remainingPct)
          : 0;
      let amount = isLast
        ? round2(remainingAmount - runningAmount)
        : workAmountTotal > 0
          ? round2(((line.amount || 0) / workAmountTotal) * remainingAmount)
          : round2(contractValue * pct / 100);
      runningPct = round2(runningPct + pct);
      runningAmount = round2(runningAmount + amount);
      return { ...line, line_category: 'work' as const, suggested_pct: pct, amount };
    });
  }

  const equipmentLine = {
    lineNumber: 0,
    description: 'Equipment',
    phase: 'closeout',
    amount: equipmentAmount,
    suggested_pct: equipmentPct,
    status: 'draft',
    conditionalKey: 'equipment_responsibility',
    line_category: 'equipment',
  } as T;

  return [...allocatedWork, equipmentLine, ...ghostLines].map((line, index) => ({
    ...line,
    lineNumber: index + 1,
  }));
}

export function newEquipmentSOVItem(projectId: string, sovId: string, sortOrder: number) {
  return {
    project_id: projectId,
    sov_id: sovId,
    item_name: 'Equipment',
    item_group: 'Equipment',
    sort_order: sortOrder,
    percent_of_contract: 0,
    value_amount: 0,
    scheduled_value: 0,
    remaining_amount: 0,
    source: 'user' as const,
    scope_section_slug: null,
    floor_label: null,
    default_enabled: true,
    line_category: 'equipment' as const,
  };
}

export function remainingEquipmentBillingAmount(valueAmount: number, totalBilled: number): number {
  return Math.max(0, round2((Number(valueAmount) || 0) - (Number(totalBilled) || 0)));
}

export function clampEquipmentBillingAmount(amount: number, remaining: number): number {
  return Math.min(Math.max(0, round2(Number(amount) || 0)), Math.max(0, round2(remaining)));
}

export function equipmentBillingPercent(amount: number, valueAmount: number): number {
  if (valueAmount <= 0 || amount <= 0) return 0;
  return Math.min(100, Math.round((amount / valueAmount) * 100 * 1_000_000) / 1_000_000);
}
