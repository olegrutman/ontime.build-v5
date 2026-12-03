import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Trash2 } from 'lucide-react';

export function BulkDeleteUsersDialog({ open, onOpenChange, users, busy, onConfirm }: {
  open: boolean; onOpenChange: (open: boolean) => void;
  users: { user_id: string; email: string; full_name: string | null }[];
  busy: boolean; onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [confirmation, setConfirmation] = useState('');
  return <Dialog open={open} onOpenChange={value => { if (!busy) onOpenChange(value); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto" onInteractOutside={e => { if (busy) e.preventDefault(); }} onEscapeKeyDown={e => { if (busy) e.preventDefault(); }}>
      <DialogHeader>
        <DialogTitle>Delete {users.length} selected user{users.length === 1 ? '' : 's'}?</DialogTitle>
        <DialogDescription>This permanently removes these accounts. This cannot be undone.</DialogDescription>
      </DialogHeader>
      <ul className="max-h-48 overflow-y-auto divide-y rounded-md border">
        {users.map(user => <li key={user.user_id} className="p-3 text-sm break-words">
          <p className="font-medium">{user.full_name || user.email}</p>
          {user.full_name && <p className="text-muted-foreground">{user.email}</p>}
        </li>)}
      </ul>
      <div className="space-y-2"><Label htmlFor="bulk-delete-reason">Reason (required)</Label>
        <Textarea id="bulk-delete-reason" value={reason} onChange={e => setReason(e.target.value)} disabled={busy} />
      </div>
      <div className="space-y-2"><Label htmlFor="bulk-delete-confirm">Type DELETE to confirm</Label>
        <Input id="bulk-delete-confirm" value={confirmation} onChange={e => setConfirmation(e.target.value)} disabled={busy} autoComplete="off" />
      </div>
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button variant="destructive" disabled={busy || reason.trim().length < 3 || confirmation !== 'DELETE' || users.length === 0} onClick={() => onConfirm(reason.trim())}>
          <Trash2 className="h-4 w-4 mr-2 shrink-0" />{busy ? 'Deleting users…' : `Delete ${users.length} user${users.length === 1 ? '' : 's'}`}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}