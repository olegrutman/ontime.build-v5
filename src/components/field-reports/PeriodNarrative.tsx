import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { SheetSection } from '@/components/documents/TypedSheet';

// The parent keys this editor by identity, company, project and exact dates.
export function PeriodNarrative({ projectId, orgId, start, end, recordsUpdatedAt }: {
  projectId: string; orgId: string; start: string; end: string; recordsUpdatedAt: number;
}) {
  const queryClient = useQueryClient();
  const key = ['project-summary-paragraph', projectId, orgId, start, end];
  const [draft, setDraft] = useState<string | null>(null);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState('');
  const [generatedAt, setGeneratedAt] = useState<number | null>(null);
  const busy = useRef(false);
  const saved = useQuery({ queryKey: key, queryFn: async () => {
    const { data, error } = await supabase.from('project_summary_paragraphs').select('paragraph, updated_at')
      .eq('project_id', projectId).eq('organization_id', orgId).eq('start_date', start).eq('end_date', end).maybeSingle();
    if (error) throw error;
    return data;
  } });
  const text = draft ?? saved.data?.paragraph ?? '';
  const generate = useMutation({ mutationFn: async () => {
    if (busy.current) return;
    busy.current = true;
    setPartial(''); setError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Please sign in again.');
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/project-summary-narrative`, {
        method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json',
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ project_id: projectId, start, end }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'The summary could not be generated. Your existing paragraph is unchanged.');
      }
      if (!response.body) throw new Error('The summary returned no text.');
      const reader = response.body.getReader(), decoder = new TextDecoder();
      let buffer = '', preview = '', finalText: string | null = null;
      const line = (value: string) => {
        if (!value.trim()) return;
        const event = JSON.parse(value);
        if (event.type === 'error') throw new Error(event.message);
        if (event.type === 'delta') { preview += event.text; setPartial(preview); }
        if (event.type === 'done') finalText = event.text;
      };
      while (true) {
        const chunk = await reader.read();
        buffer += decoder.decode(chunk.value, { stream: !chunk.done });
        const lines = buffer.split('\n'); buffer = lines.pop() || '';
        for (const value of lines) line(value);
        if (chunk.done) break;
      }
      line(buffer);
      if (!finalText) throw new Error('The summary did not finish. Your existing paragraph is unchanged.');
      setDraft(finalText); setPartial(''); setGeneratedAt(Date.now());
    } finally { busy.current = false; }
  }, onError: (error: Error) => setError(error.message) });
  const save = useMutation({ mutationFn: async () => {
    const { error } = await supabase.from('project_summary_paragraphs').upsert({
      project_id: projectId, organization_id: orgId, start_date: start, end_date: end,
      paragraph: text.trim(), updated_at: new Date().toISOString(),
    });
    if (error) throw error;
  }, onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: key }); setDraft(null); setError(''); },
    onError: () => setError('The paragraph could not be saved. Your edits are still here; try saving again.') });
  const changed = draft !== null && text.trim() !== (saved.data?.paragraph || '');
  return <SheetSection title="Executive summary">
    <div className="no-print space-y-3">
      <p className="text-xs text-muted-foreground">AI writes from this period’s visible project records. Review the facts before sharing. Saved text is private to your company.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={generate.isPending || save.isPending || saved.isLoading || saved.isError}
          onClick={() => generate.mutate()}>
          {generate.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {generate.isPending ? 'Writing summary…' : text ? 'Regenerate summary' : 'Generate summary'}
        </Button>
        <Button size="sm" disabled={!changed || generate.isPending || save.isPending || saved.isError} onClick={() => save.mutate()}>
          {save.isPending && <Loader2 className="animate-spin" />}Save paragraph
        </Button>
      </div>
      {saved.isError && <p className="text-sm text-destructive">Could not load your company’s saved paragraph. <button className="underline" onClick={() => saved.refetch()}>Try again</button></p>}
      {generatedAt !== null && recordsUpdatedAt > generatedAt && <p className="text-xs text-muted-foreground">The report was refreshed after this paragraph was generated. Regenerate to include any new records.</p>}
      {text && generatedAt === null && <p className="text-xs text-muted-foreground">Saved paragraphs do not update automatically. Regenerate after records change.</p>}
      <Label htmlFor="period-narrative">Summary paragraph</Label>
      <Textarea id="period-narrative" className="min-h-36 text-sm leading-relaxed" maxLength={6000} value={text}
        disabled={generate.isPending || save.isPending || saved.isLoading || saved.isError}
        placeholder="Generate a paragraph or write your own summary."
        onChange={event => { setDraft(event.target.value); setError(''); }} />
      <p className="text-xs text-muted-foreground" role="status">{generate.isPending ? 'Reading records and writing your paragraph…' : changed ? 'Unsaved changes · current text will be included when you print.' : saved.data ? 'Saved for your company.' : 'No paragraph saved yet.'}</p>
      {partial && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground" aria-label="AI writing preview">{partial}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
    <p className="hidden whitespace-pre-wrap break-words text-sm leading-relaxed print:block">{text || 'No executive summary prepared.'}</p>
  </SheetSection>;
}