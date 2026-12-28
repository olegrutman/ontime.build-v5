import { supabase } from '@/integrations/supabase/client';

export type PaymentEventType = 'SENT' | 'RECEIVED' | 'SENT_CORRECTED' | 'RECEIVED_CORRECTED';

export interface InvoicePaymentEvent {
  id: string;
  invoice_id: string;
  event_type: PaymentEventType;
  actor_user_id: string | null;
  actor_org_id: string | null;
  payment_date: string | null;
  method: string | null;
  reference: string | null;
  note: string | null;
  reason: string | null;
  created_at: string;
}

export const PAYMENT_EVENT_LABEL: Record<PaymentEventType, string> = {
  SENT: 'Payment sent',
  RECEIVED: 'Payment received',
  SENT_CORRECTED: 'Payment sent removed',
  RECEIVED_CORRECTED: 'Payment received removed',
};

export interface PaymentActionInput {
  status: string;
  paymentSentAt: string | null | undefined;
  /** The company that issued the invoice and is owed the money. */
  isIssuer: boolean;
  /** The company that received the invoice and pays it. */
  isPayer: boolean;
}

export interface PaymentActions {
  canRecordSent: boolean;
  canConfirmReceived: boolean;
  canCorrectSent: boolean;
  canCorrectReceived: boolean;
}

/**
 * Who may do what with a payment. The paying company records that a payment was sent;
 * only the issuing company's confirmation marks the invoice paid. Each side corrects its own entry.
 */
export function paymentActions({ status, paymentSentAt, isIssuer, isPayer }: PaymentActionInput): PaymentActions {
  const approved = status === 'APPROVED';
  return {
    canRecordSent: isPayer && approved && !paymentSentAt,
    canConfirmReceived: isIssuer && approved,
    canCorrectSent: isPayer && approved && !!paymentSentAt,
    canCorrectReceived: isIssuer && status === 'PAID',
  };
}

export interface PaymentEntry {
  date: string; // yyyy-MM-dd
  method: string | null;
  reference: string | null;
  note: string | null;
}

export async function recordPaymentSent(invoiceId: string, entry: PaymentEntry) {
  const { error } = await supabase.rpc('record_invoice_payment_sent', {
    _invoice_id: invoiceId, _sent_on: entry.date, _method: entry.method!, _reference: entry.reference!, _note: entry.note!,
  });
  if (error) throw error;
}

export async function confirmPaymentReceived(invoiceId: string, entry: PaymentEntry) {
  const { error } = await supabase.rpc('confirm_invoice_payment_received', {
    _invoice_id: invoiceId, _received_on: entry.date, _method: entry.method!, _reference: entry.reference!, _note: entry.note!,
  });
  if (error) throw error;
}

export async function correctPayment(invoiceId: string, reason: string) {
  const { error } = await supabase.rpc('correct_invoice_payment', { _invoice_id: invoiceId, _reason: reason });
  if (error) throw error;
}

export async function fetchPaymentEvents(invoiceId: string): Promise<InvoicePaymentEvent[]> {
  const { data, error } = await supabase
    .from('invoice_payment_events')
    .select('*')
    .eq('invoice_id', invoiceId)
    .order('created_at')
    .order('id');
  if (error) throw error;
  return (data || []) as InvoicePaymentEvent[];
}
