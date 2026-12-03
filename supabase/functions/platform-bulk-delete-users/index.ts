import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { validateBulkDeletion, deleteUsersSequentially } from '../_shared/bulkUserDeletion.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key || !serviceKey) return json({ error: 'Account service unavailable.' }, 503);
    const authorization = req.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return json({ error: 'Unauthorized' }, 401);
    const client = createClient(url, key, { global: { headers: { Authorization: authorization } } });
    const { data, error } = await client.auth.getClaims(authorization.slice(7));
    const actorId = data?.claims?.sub;
    if (error || !actorId) return json({ error: 'Unauthorized' }, 401);
    const admin = createClient(url, serviceKey);
    const { data: staff, error: roleError } = await admin.from('platform_users').select('platform_role').eq('user_id', actorId).maybeSingle();
    if (roleError || staff?.platform_role !== 'PLATFORM_OWNER') return json({ error: 'Only the platform owner can delete users in bulk.' }, 403);
    const body = await req.json();
    let validated;
    try { validated = validateBulkDeletion(staff.platform_role, actorId, body.user_ids, body.reason); }
    catch (error) { return json({ error: error instanceof Error ? error.message : 'Invalid request.' }, 400); }
    // Delegate each deletion with the owner's original token: retain existing cleanup,
    // protected-account checks and per-user audit logging, never privileged shortcuts.
    const results = await deleteUsersSequentially(validated.ids, async (user_id) => {
      const { data: result, error: actionError } = await client.functions.invoke('platform-support-action', {
        body: { action_type: 'DELETE_USER', user_id, reason: validated.reason },
      });
      if (actionError) {
        let message = actionError.message;
        try { const detail = await actionError.context?.json(); if (detail?.error) message = String(detail.error); } catch { /* use original error */ }
        throw new Error(message);
      }
      if (result?.error) throw new Error(String(result.error));
    });
    return json({ results });
  } catch {
    return json({ error: 'Unable to process user deletion.' }, 500);
  }
});