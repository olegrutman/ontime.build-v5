import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

// Execute the deployed handler's recipient loop with email and storage replaced.
// This exercises the token write as well as the email, without sending real mail.
async function sendCopy(includePrices: boolean) {
  const source = readFileSync('supabase/functions/send-po-documents/index.ts', 'utf8');
  const start = source.indexOf('    const failed: string[] = [];');
  const end = source.indexOf('    return json({', start);
  if (start < 0 || end < 0) throw new Error('Email recipient loop not found');
  const loop = source.slice(start, end).replace('const failed: string[]', 'const failed').replace('(e as Error).message', 'e.message');
  const code = `(async () => { ${loop} return failed; })()`;
  const insert = vi.fn(() => ({ select: () => ({ single: async () => ({ data: { token: 'pricing-token' }, error: null }) }) }));
  const queueEmail = vi.fn(async () => undefined);
  const renderEmail = vi.fn(() => '<body>Enter prices</body>');
  const failed = await runInNewContext(code, {
    includePrices, recipients: ['buyer@example.com'],
    svc: { from: () => ({ insert }) }, poId: 'po-1', user: { id: 'user-1' },
    po: { po_number: 'PO-1', po_name: 'Materials' }, origin: 'https://ontime.build',
    html: '<body>Download PDF</body>', text: 'PDF: private-document-link',
    intro: 'Shared order', rows: [], extraHtml: '', queueEmail, renderEmail, console,
  });
  return { insert, queueEmail, renderEmail, failed };
}

describe('Email PO pricing link access', () => {
  it('a price-free copy sends documents without creating any pricing token', async () => {
    const sent = await sendCopy(false);
    expect(sent.failed).toHaveLength(0);
    expect(sent.insert).not.toHaveBeenCalled();
    expect(sent.renderEmail).not.toHaveBeenCalled();
    expect(sent.queueEmail).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.objectContaining({
      to: 'buyer@example.com', html: '<body>Download PDF</body>', text: 'PDF: private-document-link',
    }));
  });
  it('a copy with authorized prices retains the supplier pricing link', async () => {
    const sent = await sendCopy(true);
    expect(sent.failed).toHaveLength(0);
    expect(sent.insert).toHaveBeenCalledExactlyOnceWith({ po_id: 'po-1', email: 'buyer@example.com', created_by: 'user-1' });
    expect(sent.renderEmail).toHaveBeenCalledWith(expect.objectContaining({ ctaLabel: 'Enter prices', ctaUrl: 'https://ontime.build/external/po/pricing-token' }));
    expect(sent.queueEmail).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.objectContaining({ text: 'PDF: private-document-link\n\nEnter prices: https://ontime.build/external/po/pricing-token' }));
  });
});