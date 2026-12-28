import { useState } from 'react';
import { format } from 'date-fns';
import { Loader2, DollarSign } from 'lucide-react';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';

import type { PaymentEntry } from '@/lib/invoicePayment';

export type PaymentDialogMode = 'sent' | 'received';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  amountLabel: string;
  loading?: boolean | undefined;
  mode: PaymentDialogMode;
  /** Name of the other company on the invoice. */
  otherCompany?: string | null | undefined;
  /** Details the paying company already recorded, offered as a starting point. */
  defaults?: { method?: string | null | undefined; reference?: string | null | undefined } | undefined;
  onConfirm: (details: PaymentEntry) => void;
}

const METHODS = ['Check', 'ACH', 'Wire', 'Card', 'Other'];

export function RecordPaymentDialog({ open, onOpenChange, amountLabel, loading, mode, otherCompany, defaults, onConfirm }: Props) {
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [method, setMethod] = useState<string>(defaults?.method && METHODS.includes(defaults.method) ? defaults.method : '');
  const [reference, setReference] = useState(defaults?.reference ?? '');
  const [note, setNote] = useState('');

  const submit = () => {
    onConfirm({
      date,
      method: method || null,
      reference: reference.trim() || null,
      note: note.trim() || null,
    });
  };

  const other = otherCompany || 'the other company';
  const title = mode === 'sent' ? 'Record payment sent' : 'Confirm payment received';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {mode === 'sent'
              ? `Tells ${other} that you sent payment for ${amountLabel}. The invoice stays unpaid until they confirm they received it.`
              : `Marks ${amountLabel} as paid. ${other} is notified, and the entry is kept in the payment history.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="payment-date">{mode === 'sent' ? 'Date sent' : 'Date received'}</Label>
            <Input
              id="payment-date"
              type="date"
              value={date}
              max={format(new Date(), 'yyyy-MM-dd')}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="payment-method">Method (optional)</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger id="payment-method">
                <SelectValue placeholder="Select method" />
              </SelectTrigger>
              <SelectContent>
                {METHODS.map((m) => (
                  <SelectItem key={m} value={m}>{m}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="payment-ref">Reference # (optional)</Label>
            <Input
              id="payment-ref"
              value={reference}
              maxLength={100}
              placeholder="Check #, ACH trace, confirmation"
              onChange={(e) => setReference(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="payment-note">Note (optional)</Label>
            <Textarea
              id="payment-note"
              value={note}
              maxLength={500}
              rows={2}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={loading || !date}>
            {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <DollarSign className="h-4 w-4 mr-2" />}
            {title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
