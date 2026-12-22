import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { GatewayError, streamResponse } from 'npm:@lovable.dev/ai-gateway@0.3.8';
import type {} from '../_shared/ai-gateway/models.d.ts';
import { narrativeFacts, NARRATIVE_INSTRUCTIONS, validNarrativeRange } from '../_shared/periodNarrative.ts';

const Body = z.object({ project_id: z.string().uuid(), start: z.string(), end: z.string() }).strict()
  .refine(v => validNarrativeRange(v.start, v.end), 'Choose a valid reporting period.');
const json = (error: string, status: number) => new Response(JSON.stringify({ error }), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});
function safeError(error: unknown) {
  if (error instanceof GatewayError) {
    console.error('Project summary AI failed', { code: error.code, ids: error.ids, outcome: error.outcome });
    if (error.httpStatus === 402) return 'AI summaries are unavailable until workspace credits are restored. You can still write the paragraph yourself.';
    if (error.httpStatus === 429) return 'The summary writer is busy. Wait before trying again.';
  }
  return 'The summary could not be finished. Your report and any existing paragraph are unchanged.';
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json('Method not allowed', 405);
  try {
    const authorization = req.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return json('Please sign in again.', 401);
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authorization } },
    });
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user) return json('Please sign in again.', 401);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json('Choose a valid project and reporting period.', 400);
    const { project_id, start, end } = parsed.data;
    // The caller supplies only the project and dates. Read facts with their JWT,
    // retaining exactly the report RPC's company and released-item privacy.
    const { data: summary, error } = await client.rpc('get_project_period_summary', {
      _project_id: project_id, _start_date: start, _end_date: end,
    });
    if (error || !summary) return json('This project report is not available to your account.', 403);
    const { data: project, error: projectError } = await client.from('projects').select('name').eq('id', project_id).single();
    if (projectError) return json('This project is not available to your account.', 403);
    const facts = JSON.stringify({ project: project.name, start, end, records: narrativeFacts(summary) });
    // Refuse rather than silently truncate a large period and misstate its facts.
    if (facts.length > 600000) return json('This period has too many records for one AI summary. Choose a shorter reporting period.', 400);
    const encoder = new TextEncoder();
    const body = new ReadableStream({
      async start(controller) {
        let connected = true;
        const send = (event: unknown) => {
          if (connected) try { controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); } catch { connected = false; }
        };
        send({ type: 'status', message: 'Reading project records…' });
        try {
          const stream = await streamResponse({ model: 'openai/gpt-6-astra',
            instructions: NARRATIVE_INSTRUCTIONS,
            input: [{ role: 'user', content: [{ type: 'input_text', text: facts }] }],
            reasoning: { effort: 'low' }, max_output_tokens: 1000,
          });
          let text = '', refused = false, completed = false;
          for await (const event of stream) {
            if (event.type === 'response.output_text.delta') { text += event.delta; send({ type: 'delta', text: event.delta }); }
            if (event.type === 'response.refusal.delta') refused = true;
            if (event.type === 'response.completed') completed = true;
          }
          if (refused) send({ type: 'error', message: 'The AI could not summarize these records. You can write the paragraph yourself.' });
          else if (!completed || !text.trim()) send({ type: 'error', message: 'The AI returned an incomplete summary. Your existing paragraph is unchanged.' });
          else send({ type: 'done', text: text.trim().replace(/\s*\n\s*/g, ' ') });
        } catch (error) { send({ type: 'error', message: safeError(error) }); }
        finally { if (connected) controller.close(); }
      },
      // A disconnected browser does not cancel or replay the model call.
    });
    return new Response(body, { headers: { ...corsHeaders, 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' } });
  } catch (error) { return json(safeError(error), 500); }
});