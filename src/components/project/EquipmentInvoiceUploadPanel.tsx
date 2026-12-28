import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, FileText, FileUp, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { saveEquipmentCost } from '@/hooks/useEquipmentCosts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { equipmentFormError } from '@/lib/equipmentCost';
import { parseMoney } from '@/lib/money';
import { equipmentInvoiceFileError, initialEquipmentProject, type EquipmentInvoiceRead } from '@/lib/equipmentInvoice';

const blank = () => ({ vendor: '', description: '', invoiceNumber: '', entryDate: '', rentalStart: '', rentalEnd: '', amount: '' });
type Phase = 'idle' | 'reading' | 'review' | 'error';

async function functionErrorMessage(error: unknown) {
  const context = (error as { context?: Response | undefined })?.context;
  if (context) {
    try {
      const body = await context.json() as { error?: string | undefined };
      if (body.error) return body.error;
    } catch { /* use the function client's message */ }
  }
  return error instanceof Error ? error.message : 'The invoice could not be read.';
}

/**
 * Shared AI intake for a project equipment card and the company-wide Invoices
 * register. The PDF is transient while it is read; it is stored only when the
 * user confirms the review and saves the cost.
 */
export function EquipmentInvoiceUploadPanel({ orgId, orgType, fixedProjectId, onCancel, onSaved }: {
  orgId: string;
  orgType: 'GC' | 'TC' | 'FC';
  fixedProjectId?: string | undefined;
  onCancel?: (() => void) | undefined;
  onSaved: (projectId: string) => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [file, setFile] = useState<File | null>(null);
  const [read, setRead] = useState<EquipmentInvoiceRead | null>(null);
  const [form, setForm] = useState(blank);
  const [projectId, setProjectId] = useState(fixedProjectId ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof ReturnType<typeof blank>) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }));

  const reset = () => {
    setPhase('idle'); setFile(null); setRead(null); setForm(blank());
    setProjectId(fixedProjectId ?? ''); setProblem(null); setDragging(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const processFile = async (next: File) => {
    const error = equipmentInvoiceFileError(next);
    if (error) { setProblem(error); setPhase('error'); return; }
    setFile(next); setProblem(null); setPhase('reading');
    try {
      const body = new FormData();
      body.append('org_id', orgId);
      if (fixedProjectId) body.append('fixed_project_id', fixedProjectId);
      body.append('file', next, next.name);
      const { data, error: invokeError } = await supabase.functions.invoke('equipment-invoice-intake', { body });
      if (invokeError) throw new Error(await functionErrorMessage(invokeError));
      if (data?.error) throw new Error(data.error);
      const result = data as EquipmentInvoiceRead;
      if (!result || !Array.isArray(result.projects) || !result.projects.length) throw new Error('No accepted projects are available for this cost.');
      setRead(result);
      setForm({
        vendor: result.vendor || '', description: result.description || '', invoiceNumber: result.invoiceNumber || '',
        entryDate: result.invoiceDate || '', rentalStart: result.rentalStart || '', rentalEnd: result.rentalEnd || '',
        amount: result.amount > 0 ? result.amount.toFixed(2) : '',
      });
      setProjectId(initialEquipmentProject(result, fixedProjectId));
      setPhase('review');
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'The invoice could not be read.');
      setPhase('error');
    }
  };

  const drop = (e: DragEvent) => {
    e.preventDefault(); setDragging(false);
    const next = e.dataTransfer.files?.[0];
    if (next) void processFile(next);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !user) { setProblem('Choose the PDF again and sign in before saving.'); return; }
    if (!projectId) { setProblem('Choose the project this equipment cost belongs to.'); return; }
    const amount = parseMoney(form.amount);
    const error = equipmentFormError({ ...form, amount });
    setProblem(error);
    if (error) return;
    setSaving(true);
    try {
      await saveEquipmentCost({ ...form, amount, file, orgId, projectId, userId: user.id, isCrew: orgType === 'FC' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['equipment-costs'] }),
        queryClient.invalidateQueries({ queryKey: ['crew-spending'] }),
        queryClient.invalidateQueries({ queryKey: ['actual-costs'] }),
        queryClient.invalidateQueries({ queryKey: ['actual-costs-project-total'] }),
      ]);
      const projectName = read?.projects.find(p => p.id === projectId)?.name;
      toast.success(`Equipment cost saved${projectName ? ` to ${projectName}` : ''}`);
      onSaved(projectId);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'The equipment cost could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  if (phase === 'idle') {
    return (
      <div className="space-y-3">
        <div
          className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${dragging ? 'border-primary bg-primary/5' : 'border-border bg-accent/40'}`}
          onDrop={drop}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
        >
          <div className="rounded-full bg-background p-3"><FileUp className="h-7 w-7 text-primary" /></div>
          <div>
            <h3 className="font-semibold text-foreground">Drop the equipment invoice PDF here</h3>
            <p className="mt-1 text-xs text-muted-foreground">AI reads the details and suggests the project. You review everything before saving. Maximum 20 MB.</p>
          </div>
          <input ref={inputRef} aria-label="Equipment invoice PDF" type="file" accept="application/pdf,.pdf" className="hidden"
            onChange={e => { const next = e.target.files?.[0]; if (next) void processFile(next); }} />
          <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}><FileText className="mr-1 h-4 w-4" /> Choose PDF</Button>
        </div>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
      </div>
    );
  }

  if (phase === 'reading') {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center" role="status">
        <Loader2 className="h-9 w-9 animate-spin text-primary" />
        <h3 className="font-semibold">Reading {file?.name}…</h3>
        <p className="max-w-md text-xs text-muted-foreground">AI is checking the invoice details and your project references. Keep this window open; nothing has been saved.</p>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="space-y-4 py-4 text-center">
        <AlertTriangle className="mx-auto h-9 w-9 text-destructive" />
        <div><h3 className="font-semibold">The PDF could not be read</h3><p role="alert" className="mx-auto mt-1 max-w-md text-sm text-destructive">{problem}</p></div>
        <div className="flex flex-col justify-center gap-2 sm:flex-row">
          <Button type="button" onClick={reset}><RotateCcw className="mr-1 h-4 w-4" /> Try another PDF</Button>
          {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
        </div>
      </div>
    );
  }

  const selectedProject = read?.projects.find(p => p.id === projectId);
  const suggested = read?.projectId && projectId === read.projectId;
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="flex items-start gap-2 rounded-lg border border-border bg-accent/50 p-3 text-xs text-muted-foreground">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="min-w-0 [overflow-wrap:anywhere]"><strong className="text-foreground">{file?.name}</strong><br />Check every field — AI can make mistakes. Nothing is saved until you select Save equipment cost.</div>
      </div>

      {fixedProjectId ? (
        <div className="space-y-1"><Label>Project</Label><p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm font-medium">{selectedProject?.name || 'This project'}</p></div>
      ) : (
        <div className="space-y-1">
          <Label htmlFor="equipment-ai-project">Project</Label>
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger id="equipment-ai-project" aria-label="Project for equipment cost"><SelectValue placeholder="Choose the project" /></SelectTrigger>
            <SelectContent>{read?.projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}{p.location ? ` · ${p.location}` : ''}</SelectItem>)}</SelectContent>
          </Select>
          {suggested ? <p className="text-xs text-muted-foreground">Suggested with {Math.round((read?.projectConfidence || 0) * 100)}% confidence{read?.matchReason ? `: ${read.matchReason}` : '.'}</p>
            : <p className="text-xs text-muted-foreground">No reliable project match was selected. Choose it yourself.</p>}
        </div>
      )}

      {!!read?.warnings.length && <ul className="space-y-1 rounded-lg border border-border p-3 text-xs text-muted-foreground">{read.warnings.map(w => <li key={w}>• {w}</li>)}</ul>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="equipment-ai-vendor">Rental company</Label><Input id="equipment-ai-vendor" value={form.vendor} onChange={set('vendor')} /></div>
        <div className="space-y-1"><Label htmlFor="equipment-ai-description">Equipment</Label><Input id="equipment-ai-description" value={form.description} onChange={set('description')} /></div>
        <div className="space-y-1"><Label htmlFor="equipment-ai-amount">Invoice total</Label><Input id="equipment-ai-amount" inputMode="decimal" value={form.amount} onChange={set('amount')} /><p className="text-xs text-muted-foreground">Include delivery, fuel and tax.</p></div>
        <div className="space-y-1"><Label htmlFor="equipment-ai-number">Invoice number (optional)</Label><Input id="equipment-ai-number" value={form.invoiceNumber} onChange={set('invoiceNumber')} /></div>
        <div className="space-y-1"><Label htmlFor="equipment-ai-date">Invoice date</Label><Input id="equipment-ai-date" type="date" value={form.entryDate} onChange={set('entryDate')} /></div>
        <div className="space-y-1"><Label htmlFor="equipment-ai-start">On rent from (optional)</Label><Input id="equipment-ai-start" type="date" value={form.rentalStart} onChange={set('rentalStart')} /></div>
        <div className="space-y-1"><Label htmlFor="equipment-ai-end">Off rent (optional)</Label><Input id="equipment-ai-end" type="date" value={form.rentalEnd} onChange={set('rentalEnd')} /><p className="text-xs text-muted-foreground">Leave empty while it is still on site.</p></div>
      </div>
      {problem && <p role="alert" className="text-sm font-medium text-destructive">{problem}</p>}
      <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:flex-wrap">
        <Button type="submit" disabled={saving}>{saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}{saving ? 'Saving…' : 'Save equipment cost'}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={reset}>Read a different PDF</Button>
        {onCancel && <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}
