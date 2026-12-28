import { supabase } from '@/integrations/supabase/client';

const PREF_KEY = 'invoice-attach-pdf';

/** Whether the user wants a PDF copy linked in the submission email. Defaults to on. */
export function getAttachPdfPreference(): boolean {
  return localStorage.getItem(PREF_KEY) !== 'false';
}

export function setAttachPdfPreference(value: boolean) {
  localStorage.setItem(PREF_KEY, value ? 'true' : 'false');
}

/**
 * Builds the invoice PDF and stores a shareable download link on the invoice so
 * the notification email can carry it. Never throws — submitting must not fail
 * because a document could not be produced.
 */
export async function attachInvoicePdf(invoiceId: string, submitting = false, showFullScope = false): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke('generate-invoice-pdf', {
      body: { invoice_id: invoiceId, submitting, show_full_scope: showFullScope },
    });
    if (error) throw error;
    return (data as { url?: string | undefined })?.url ?? null;
  } catch (err) {
    console.error('Could not attach invoice PDF', err);
    return null;
  }
}

/** Clears a previously attached document link (e.g. when an invoice is revised). */
export async function clearInvoicePdf(invoiceId: string) {
  await supabase
    .from('invoices')
    .update({ invoice_pdf_url: null, invoice_pdf_generated_at: null })
    .eq('id', invoiceId);
}

/** Builds the same PDF for viewing, matching the on-screen full-scope choice, without changing the invoice's attached link. */
export async function exportInvoicePdf(invoiceId: string, showFullScope: boolean): Promise<string> {
  const { data, error } = await supabase.functions.invoke('generate-invoice-pdf', {
    body: { invoice_id: invoiceId, show_full_scope: showFullScope, export_only: true },
  });
  if (error) throw error;
  const url = (data as { url?: string | undefined })?.url;
  if (!url) throw new Error('Could not build the PDF');
  return url;
}
