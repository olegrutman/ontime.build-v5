import { describe, expect, it } from 'vitest';
import {
  clampEquipmentBillingAmount,
  contractCarriesEquipment,
  equipmentBillingPercent,
  normalizeEquipmentResponsibility,
  remainingEquipmentBillingAmount,
  withEquipmentSOVLine,
  type EquipmentSOVLineShape,
} from '@/lib/equipmentSOV';

const workLines: EquipmentSOVLineShape[] = [
  { lineNumber: 1, description: 'Framing', phase: 'per_floor', amount: 60_000, suggested_pct: 60, status: 'draft', conditionalKey: null },
  { lineNumber: 2, description: 'Final punch', phase: 'closeout', amount: 40_000, suggested_pct: 40, status: 'draft', conditionalKey: null },
];

describe('equipment responsibility', () => {
  it('puts equipment on the Subcontractor SOV, not the Crew SOV, when the Subcontractor is responsible', () => {
    expect(contractCarriesEquipment('Subcontractor', 'General Contractor', 'TC')).toBe(true);
    expect(contractCarriesEquipment('Crew', 'Subcontractor', 'TC')).toBe(false);
  });

  it('treats the General Contractor as the billing company on an Owner contract', () => {
    expect(contractCarriesEquipment('Owner', 'General Contractor', 'GC')).toBe(true);
    expect(contractCarriesEquipment('Subcontractor', 'General Contractor', 'GC')).toBe(false);
  });

  it('accepts the plain-language setup choices without exposing role codes', () => {
    expect(normalizeEquipmentResponsibility('General Contractor')).toBe('GC');
    expect(normalizeEquipmentResponsibility('Subcontractor')).toBe('TC');
    expect(normalizeEquipmentResponsibility('Crew')).toBe('FC');
  });
});

describe('equipment SOV allocation', () => {
  it('adds a zero-value equipment line without changing the other allocations', () => {
    const result = withEquipmentSOVLine(workLines, {
      fromRole: 'Subcontractor', toRole: 'General Contractor', responsibility: 'TC', contractValue: 100_000,
    });
    expect(result.slice(0, 2)).toMatchObject(workLines);
    expect(result[2]).toMatchObject({ description: 'Equipment', line_category: 'equipment', amount: 0, suggested_pct: 0 });
    expect(result.reduce((sum, line) => sum + line.suggested_pct, 0)).toBe(100);
  });

  it('carves the equipment value out of other lines and preserves the exact contract total', () => {
    const result = withEquipmentSOVLine(workLines, {
      fromRole: 'Subcontractor', toRole: 'General Contractor', responsibility: 'TC',
      contractValue: 100_000, equipmentBudget: 12_000,
    });
    expect(result.find(line => line.line_category === 'equipment')).toMatchObject({ amount: 12_000, suggested_pct: 12 });
    expect(result.reduce((sum, line) => sum + line.suggested_pct, 0)).toBe(100);
    expect(result.reduce((sum, line) => sum + line.amount, 0)).toBe(100_000);
    expect(result.slice(0, 2).reduce((sum, line) => sum + line.amount, 0)).toBe(88_000);
  });

  it('does not add equipment to another company or duplicate an existing equipment line', () => {
    expect(withEquipmentSOVLine(workLines, {
      fromRole: 'Crew', toRole: 'Subcontractor', responsibility: 'TC', contractValue: 100_000, equipmentBudget: 5_000,
    })).toBe(workLines);
    const once = withEquipmentSOVLine(workLines, {
      fromRole: 'Crew', toRole: 'Subcontractor', responsibility: 'FC', contractValue: 100_000,
    });
    expect(withEquipmentSOVLine(once, {
      fromRole: 'Crew', toRole: 'Subcontractor', responsibility: 'FC', contractValue: 100_000,
    })).toBe(once);
  });
});

describe('exact equipment billing', () => {
  it('bills exact cents and converts the amount to the stored completion percentage', () => {
    expect(clampEquipmentBillingAmount(1482.35, 2_000)).toBe(1482.35);
    expect(equipmentBillingPercent(1482.35, 10_000)).toBe(14.8235);
  });

  it('never allows an equipment bill above the unbilled line value', () => {
    expect(remainingEquipmentBillingAmount(10_000, 3_250.75)).toBe(6_749.25);
    expect(clampEquipmentBillingAmount(8_000, 6_749.25)).toBe(6_749.25);
    expect(equipmentBillingPercent(6_749.25, 10_000)).toBe(67.4925);
  });
});
