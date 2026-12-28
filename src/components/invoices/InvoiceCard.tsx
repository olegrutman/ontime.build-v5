import { invoiceMilestoneSummary } from './InvoiceTimeline';
import { InvoiceMilestoneTrail } from './InvoiceMilestoneTrail';
import { format, differenceInDays } from 'date-fns';
import { Calendar, DollarSign, Eye, Edit, Download, Send, CheckCircle, Loader2, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Invoice, InvoiceStatus } from '@/types/invoice';
import { HoverActions, HoverAction } from '@/components/ui/hover-actions';
import { StatusColumn, INVOICE_STATUS_OPTIONS } from '@/components/ui/status-column';
import { useState } from 'react';
import { DT, STATUS_ACCENTS } from '@/lib/design-tokens';

interface InvoiceCardProps {
  invoice: Invoice;
  onClick: () => void;
  onEdit?: ((invoice: Invoice) => void) | undefined;
  onDownload?: ((invoice: Invoice) => void) | undefined;
  onSubmit?: ((invoice: Invoice) => Promise<void>) | undefined;
  onApprove?: ((invoice: Invoice) => Promise<void>) | undefined;
  onReject?: ((invoice: Invoice) => Promise<void>) | undefined;
  onDelete?: ((invoice: Invoice) => Promise<void>) | undefined;
  canSubmit?: boolean | undefined;
  canApprove?: boolean | undefined;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function getAccent(status: string): string {
  return STATUS_ACCENTS[status as keyof typeof STATUS_ACCENTS] || '#6B7280';
}

function InvoiceAgeBadge({ invoice }: { invoice: Invoice }) {
  if (invoice.status === 'DRAFT' || invoice.status === 'PAID' || invoice.status === 'VOIDED') return null;

  const ref = invoice.status === 'APPROVED'
    ? (invoice.approved_at || invoice.submitted_at || invoice.created_at)
    : (invoice.submitted_at || invoice.created_at);
  const days = differenceInDays(new Date(), new Date(ref));
  const colors = days <= 14
    ? 'bg-state-approved-bg text-state-approved-foreground'
    : days <= 30
    ? 'bg-state-open-bg text-state-open-foreground'
    : 'bg-destructive/10 text-destructive';
  return <Badge className={cn('font-mono', 'text-xs', colors)}>{days}d</Badge>;
}

export function InvoiceCard({ 
  invoice, onClick, onEdit, onDownload, onSubmit, onApprove, onReject, onDelete,
  canSubmit = false, canApprove = false,
}: InvoiceCardProps) {
  const [submitting, setSubmitting] = useState(false);
  const [approving, setApproving] = useState(false);

  const handleSubmit = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onSubmit) return;
    setSubmitting(true);
    try { await onSubmit(invoice); } finally { setSubmitting(false); }
  };

  const handleApprove = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onApprove) return;
    setApproving(true);
    try { await onApprove(invoice); } finally { setApproving(false); }
  };

  const hoverActions: HoverAction[] = [
    { icon: <Eye className="h-4 w-4" />, label: 'View Details', onClick: (e) => { e.stopPropagation(); onClick(); } },
    ...(onEdit && invoice.status === 'DRAFT' ? [{ icon: <Edit className="h-4 w-4" />, label: 'Edit Invoice', onClick: (e: React.MouseEvent) => { e.stopPropagation(); onEdit(invoice); } }] : []),
    ...(onDownload ? [{ icon: <Download className="h-4 w-4" />, label: 'Download PDF', onClick: (e: React.MouseEvent) => { e.stopPropagation(); onDownload(invoice); } }] : []),
    ...(onDelete && invoice.status === 'DRAFT' && canSubmit ? [{ icon: <Trash2 className="h-4 w-4" />, label: 'Delete Invoice', variant: 'destructive' as const, onClick: (e: React.MouseEvent) => { e.stopPropagation(); onDelete(invoice); } }] : []),
  ];

  const showSubmitButton = canSubmit && invoice.status === 'DRAFT' && onSubmit;
  const showEditButton = canSubmit && invoice.status === 'DRAFT' && onEdit;
  const showApproveButton = canApprove && invoice.status === 'SUBMITTED' && onApprove;

  return (
    <div
      data-sasha-card="Invoice"
      className="relative group cursor-pointer bg-card border border-border rounded-lg hover:shadow-md transition-all animate-fade-in"
      onClick={onClick}
    >
      {/* 3px left accent */}
      <div
        className="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-lg"
        style={{ backgroundColor: getAccent(invoice.status) }}
      />

      <div className="pl-4 pr-3.5 py-3.5">
        <div className="mb-3">
          <div className="flex flex-col items-start gap-2 min-[380px]:flex-row min-[380px]:justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <h4 className="min-w-0 font-mono font-medium text-sm break-all">{invoice.invoice_number}</h4>
              {(invoice.co_ids?.length ?? 0) > 0 && (
                <Badge variant="outline" className="text-[0.6rem] uppercase tracking-wider shrink-0">
                  {invoice.co_ids!.length > 1 ? `${invoice.co_ids!.length} COs` : 'Change order'}
                </Badge>
              )}
            </div>

            <div className="flex max-w-full flex-wrap items-center gap-2">
              <div className="hidden sm:block">
                <HoverActions actions={hoverActions} />
              </div>
              <StatusColumn value={invoice.status} options={INVOICE_STATUS_OPTIONS} size="sm" disabled />
            </div>
          </div>
          <div className="flex items-center justify-between mt-1">
            <p className="text-xs text-muted-foreground">
              {format(new Date(invoice.created_at), 'MMM d, yyyy')}
            </p>
            <InvoiceAgeBadge invoice={invoice} />
          </div>
          <p className="text-[11px] text-muted-foreground/80 mt-0.5">
            {invoiceMilestoneSummary(invoice)}
          </p>
          <InvoiceMilestoneTrail invoice={invoice} className="mt-2" />
        </div>

        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 text-sm">
          <div className="flex items-center gap-2 min-w-0">
            <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Billing Period</p>
              <p className="font-medium text-xs truncate">
                {format(new Date(invoice.billing_period_start), 'MMM d')} –{' '}
                {format(new Date(invoice.billing_period_end), 'MMM d, yyyy')}
              </p>
            </div>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <DollarSign className="h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Amount Due</p>
              <p className="font-mono font-bold text-sm break-words [overflow-wrap:anywhere]">{formatCurrency(invoice.total_amount)}</p>
            </div>
          </div>
        </div>

        {/* Quick Action Buttons */}
        {(showSubmitButton || showEditButton || showApproveButton) && (
          <div className="flex items-center gap-2 mt-4 pt-3 border-t">
            {showEditButton && (
              <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); onEdit!(invoice); }} className="min-h-[44px] sm:min-h-0 flex-1 sm:flex-none">
                <Edit className="h-3.5 w-3.5 mr-1.5" />Edit
              </Button>
            )}
            {showSubmitButton && (
              <Button size="sm" onClick={handleSubmit} disabled={submitting} className="bg-type-sov hover:bg-type-sov min-h-[44px] sm:min-h-0 flex-1 sm:flex-none">
                {submitting ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Send className="h-3.5 w-3.5 mr-1.5" />}
                Submit
              </Button>
            )}
            {showApproveButton && (
              <Button size="sm" onClick={handleApprove} disabled={approving} className="bg-state-approved hover:bg-state-approved min-h-[44px] sm:min-h-0 flex-1 sm:flex-none">
                {approving ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <CheckCircle className="h-3.5 w-3.5 mr-1.5" />}
                Approve
              </Button>
            )}
          </div>
        )}

        {invoice.rejection_reason && invoice.status === 'REJECTED' && (
          <div className="mt-3 p-2 bg-destructive/10 rounded text-sm text-destructive">
            <strong>Rejection:</strong> {invoice.rejection_reason}
          </div>
        )}
      </div>
    </div>
  );
}
