import { TypedSheet, SheetSection, SheetTotal, sheetDate, sheetMoney } from '@/components/documents/TypedSheet';
import { getInvoiceLineScopeText, hasInvoiceLineScopeText } from '@/lib/invoiceLineScope';
import type { Invoice, InvoiceLineItem } from '@/types/invoice';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';

export function TypedInvoiceSheet({ invoice, lineItems, projectName, siteAddress, billedBy, billedTo, reference, showFullNotes, onShowFullNotes }: {
  invoice: Invoice; lineItems: InvoiceLineItem[]; projectName: string; siteAddress: string; billedBy: string; billedTo: string; reference?: string;
  showFullNotes: boolean; onShowFullNotes: (value: boolean) => void;
}) {
  return <TypedSheet title="Invoice" number={invoice.invoice_number} status={invoice.status.replace(/_/g, ' ')} signatures={['Authorized representative', 'Payment approval']}
    fields={[
      { label: 'Project', value: projectName }, { label: 'Invoice date', value: sheetDate(invoice.created_at) },
      { label: 'Billed by', value: billedBy }, { label: 'Billed to', value: billedTo },
      { label: 'Jobsite address', value: siteAddress || '—' },
      { label: 'Billing period', value: `${sheetDate(invoice.billing_period_start)} – ${sheetDate(invoice.billing_period_end)}` },
      { label: 'Source order', value: reference || '—' },
      { label: 'Approved', value: sheetDate(invoice.approved_at) }, { label: 'Paid', value: sheetDate(invoice.paid_at) },
    ]}
    controls={hasInvoiceLineScopeText(lineItems) && <div className="flex items-center gap-2"><Switch id="typed-invoice-scope" checked={showFullNotes} onCheckedChange={onShowFullNotes} /><Label htmlFor="typed-invoice-scope">Show full scope</Label></div>}>
    <SheetSection title="01 · Billed items">
      <ol className="divide-y divide-border">
        {lineItems.map((item, index) => <li key={item.id} className="py-3 break-words [overflow-wrap:anywhere]">
          <p className="text-sm font-semibold">{index + 1}. {item.description}</p>
          {getInvoiceLineScopeText(item, showFullNotes) && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{getInvoiceLineScopeText(item, showFullNotes)}</p>}
          <dl className="mt-3 grid grid-cols-1 gap-x-5 sm:grid-cols-3">
            <SheetTotal label="Previously billed" value={item.previous_billed} /><SheetTotal label="This invoice" value={item.current_billed} /><SheetTotal label="Remaining" value={item.scheduled_value - item.total_billed} />
          </dl>
        </li>)}
      </ol>
      {lineItems.length === 0 && <p className="text-sm text-muted-foreground">No billed items.</p>}
      <dl className="ml-auto mt-5 w-full max-w-sm border-t-2 border-command pt-3">
        <SheetTotal label="Subtotal" value={invoice.subtotal} />
        {invoice.retainage_amount > 0 && <SheetTotal label="Retainage withheld" value={-invoice.retainage_amount} />}
        <div className="mt-2 border-t-2 border-command pt-2"><SheetTotal label={invoice.status === 'PAID' ? 'Invoice total · Paid' : 'Invoice total'} value={invoice.total_amount} /></div>
      </dl>
    </SheetSection>
    {invoice.notes && <SheetSection title="02 · Notes & payment instructions"><p className="whitespace-pre-wrap break-words text-sm">{invoice.notes}</p></SheetSection>}
    {invoice.status === 'PAID' && <SheetSection title="Payment record"><p className="break-words text-sm">{sheetDate(invoice.paid_at)} · {invoice.payment_method || '—'}{invoice.payment_reference ? ` · ${invoice.payment_reference}` : ''} · {sheetMoney(invoice.total_amount)}</p>{invoice.payment_note && <p className="mt-2 whitespace-pre-wrap text-sm">{invoice.payment_note}</p>}</SheetSection>}
    {invoice.status === 'VOIDED' && <SheetSection title="Voided"><p className="text-sm">{invoice.void_reason || 'This invoice is excluded from billing totals.'}</p></SheetSection>}
    {invoice.status === 'REJECTED' && invoice.rejection_reason && <SheetSection title="Returned for correction"><p className="text-sm">{invoice.rejection_reason}</p></SheetSection>}
  </TypedSheet>;
}