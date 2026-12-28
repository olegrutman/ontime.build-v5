import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: 'sent' | 'received';
  invoiceNumber: string;
  otherCompany?: string | null | undefined;
  loading?: boolean | undefined;
  onConfirm: (reason: string) => void;
}

export function CorrectPaymentDialog({ open, onOpenChange, kind, invoiceNumber, otherCompany, loading, onConfirm }: Props) {
  const [reason, setReason] = useState('');
  const other = otherCompany || 'The other company';
  const valid = reason.trim().length >= 3;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{kind === 'sent' ? 'Remove payment sent' : 'Remove payment received'}</DialogTitle>
          <DialogDescription>
            {kind === 'sent'
              ? `Removes the payment sent from ${invoiceNumber}. You can record it again with the right details.`
              : `${invoiceNumber} goes back to approved and unpaid.`}{' '}
            {other} is notified, and the removed entry stays in the payment history with your reason.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="payment-correction-reason">Reason</Label>
          <Textarea
            id="payment-correction-reason"
            value={reason}
            maxLength={500}
            rows={3}
            placeholder="Wrong invoice, check returned, entered twice…"
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>Cancel</Button>
          <Button variant="destructive" onClick={() => onConfirm(reason.trim())} disabled={loading || !valid}>
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Remove payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
