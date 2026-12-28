import { describe, expect, it } from 'vitest';
import { privateCostDescription, privateCostLabel, privateCostTypeFromDescription } from '@/lib/privateCostType';

describe('private cost categories', () => {
  it('saves the category as a plain label', () => {
    expect(privateCostDescription('labor_wages')).toBe('Wages');
    expect(privateCostDescription('subcontractor')).toBe('Subcontractor');
  });

  it('reads back new and older saved notes', () => {
    expect(privateCostTypeFromDescription('Equipment')).toBe('equipment');
    expect(privateCostTypeFromDescription('Internal cost (labor wages)')).toBe('labor_wages');
    expect(privateCostTypeFromDescription('Internal cost (subcontractor)')).toBe('subcontractor');
  });

  it('keeps a custom note and never invents a category for it', () => {
    expect(privateCostTypeFromDescription('Internal: dumpster rental')).toBeNull();
    expect(privateCostLabel('Internal: dumpster rental')).toBe('Internal: dumpster rental');
    expect(privateCostLabel(null)).toBe('Private cost');
    expect(privateCostLabel('Internal cost (materials)')).toBe('Materials');
  });
});
