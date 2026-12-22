import { describe, expect, it } from 'vitest';
import { narrativeFacts, validNarrativeRange, NARRATIVE_INSTRUCTIONS } from '../../supabase/functions/_shared/periodNarrative';

describe('project narrative safeguards', () => {
  it('rejects reversed and impossible reporting dates', () => {
    expect(validNarrativeRange('2026-12-01', '2026-12-31')).toBe(true);
    expect(validNarrativeRange('2026-12-31', '2026-12-01')).toBe(false);
    expect(validNarrativeRange('2026-02-30', '2026-03-01')).toBe(false);
  });
  it('never sends hidden order amounts or private photo paths to the writer', () => {
    const facts = narrativeFacts({ viewer: { show_order_amounts: false }, field: {}, site: {},
      orders: { approved_value: 99999, orders: [{ title: 'Deck', value: 99999 }] },
      invoices: { sent_total: 125 }, photos: [{ storage_path: 'private/file.jpg' }] });
    expect(JSON.stringify(facts)).not.toContain('99999');
    expect(JSON.stringify(facts)).not.toContain('private/file');
    expect(facts.invoices).toEqual({ sent_total: 125 });
  });
  it('preserves authorized financials and exact field evidence', () => {
    const data = { viewer: { show_order_amounts: true }, field: { hours: 380 }, site: {},
      orders: { approved_value: 850, orders: [] }, invoices: { payments_received: 100 } };
    expect(narrativeFacts(data)).toEqual(data);
  });
  it('explicitly separates approval, completion, invoices and payments in the writing rules', () => {
    expect(NARRATIVE_INSTRUCTIONS).toContain('Order approval is not work completion');
    expect(NARRATIVE_INSTRUCTIONS).toContain('Sent invoices are not payments');
    expect(NARRATIVE_INSTRUCTIONS).toContain('never invent facts');
  });
});