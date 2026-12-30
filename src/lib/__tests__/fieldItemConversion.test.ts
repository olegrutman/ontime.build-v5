import { describe, it, expect } from 'vitest';
import { conversionFor } from '../fieldItemConversion';
import { canConfirmFieldDelivery, fieldConversionLabel, fieldConversionMessage, fieldReceiptProblem } from '../fieldItemConversionData';

describe('field item conversion', () => {
  it('extra work becomes a work order once reviewable', () => {
    expect(conversionFor({ kind: 'extra_work', status: 'released' })).toBe('work_order');
  });
  it('material becomes a material order', () => {
    expect(conversionFor({ kind: 'material', status: 'crew_confirmed' })).toBe('material_order');
  });
  it('drafts and already converted items cannot convert', () => {
    expect(conversionFor({ kind: 'material', status: 'draft' })).toBeNull();
    expect(conversionFor({ kind: 'extra_work', status: 'converted' })).toBeNull();
  });
  it('progress, blockers and hours never convert', () => {
    expect(conversionFor({ kind: 'progress', status: 'released' })).toBeNull();
    expect(conversionFor({ kind: 'hours', status: 'released' })).toBeNull();
  });
  it('names the button after the order it makes', () => {
    expect(fieldConversionLabel('work_order')).toBe('Make work order');
    expect(fieldConversionLabel('material_order')).toBe('Make material order');
    expect(fieldConversionMessage('material_order', true).description).toContain('trim');
  });
  it('a delivery can be confirmed only once the supplier has the order', () => {
    for (const status of ['ORDERED', 'READY_FOR_DELIVERY', 'DELIVERED', 'FINALIZED']) expect(canConfirmFieldDelivery(status)).toBe(true);
    for (const status of ['ACTIVE', 'PENDING_APPROVAL', 'SUBMITTED', 'PRICED', undefined, null]) expect(canConfirmFieldDelivery(status)).toBe(false);
  });
  it('a received amount must be above zero', () => {
    expect(fieldReceiptProblem(4)).toBeNull();
    expect(fieldReceiptProblem(0)).toBe('Enter how many arrived.');
    expect(fieldReceiptProblem(-1)).toBe('Enter how many arrived.');
    expect(fieldReceiptProblem(Number.NaN)).toBe('Enter how many arrived.');
  });
});
