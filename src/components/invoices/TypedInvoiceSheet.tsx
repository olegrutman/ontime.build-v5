import { TypedSheet, SheetSection, SheetTotal, sheetDate, sheetMoney } from '@/components/documents/TypedSheet';
import { getInvoiceLineScopeText, hasInvoiceLineScopeText } from '@/lib/invoiceLineScope';
import type { Invoice, InvoiceLineItem } from '@/types/invoice';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';

export function TypedInvoiceSheet({ invoice, lineItems, projectName, siteAddress, billedBy, billedTo, reference, showFullNotes, onShowFullNotes }: {
  invoice: Invoice; lineItems: InvoiceLineItem[]; projectName: string; siteAddress: string; billedBy: string; billedTo: string; reference?: string | undefined;
  showFullNotes: boolean; onShowFullNotes: (value: boolean) => void;
}) {
  // Progress columns only make sense for schedule-of-values lines; order-based lines are plain amount rows.
  const hasSchedule = lineItems.some((item) => item.scheduled_value > 0);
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
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-command text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <th className="w-8 py-2 pr-2">#</th>
              <th className="py-2 pr-3">Description</th>
              {hasSchedule && <><th className="py-2 pl-3 text-right whitespace-nowrap">Scheduled value</th><th className="py-2 pl-3 text-right whitespace-nowrap">Previously billed</th></>}
              <th className="py-2 pl-3 text-right whitespace-nowrap">{hasSchedule ? 'This invoice' : 'Amount'}</th>
              {hasSchedule && <th className="py-2 pl-3 text-right whitespace-nowrap">Balance to finish</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {lineItems.map((item, index) => {
              const scheduled = item.scheduled_value > 0;
              return <tr key={item.id} className="align-top">
                <td className="py-3 pr-2 font-mono text-muted-foreground">{index + 1}</td>
                <td className="py-3 pr-3 break-words [overflow-wrap:anywhere]">
                  <p className="font-semibold">{item.description}</p>
                  {getInvoiceLineScopeText(item, showFullNotes) && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{getInvoiceLineScopeText(item, showFullNotes)}</p>}
                </td>
                {hasSchedule && <><td className="py-3 pl-3 text-right font-mono whitespace-nowrap">{scheduled ? sheetMoney(item.scheduled_value) : '—'}</td><td className="py-3 pl-3 text-right font-mono whitespace-nowrap">{scheduled ? sheetMoney(item.previous_billed) : '—'}</td></>}
                <td className="py-3 pl-3 text-right font-mono font-semibold whitespace-nowrap">{sheetMoney(item.current_billed)}</td>
                {hasSchedule && <td className="py-3 pl-3 text-right font-mono whitespace-nowrap">{scheduled ? sheetMoney(item.scheduled_value - item.total_billed) : '—'}</td>}
              </tr>;
            })}
          </tbody>
        </table>
      </div>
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