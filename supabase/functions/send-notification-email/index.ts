// Emails the business-critical in-app alerts (Tier 1 money + Tier 2 blocked work).
// Called by the AFTER INSERT trigger on public.notifications, which only fires for
// an allowlisted set of notification types.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { serviceClient, queueEmail, renderEmail } from '../_shared/coEmail.ts';
import { alertIdempotencyKey } from '../_shared/alertDelivery.ts';
import { SMS_ALERT_TYPES, buildAlertSms, channelAllowed, normalizeUsPhone, smsEligibility } from '../_shared/sms.ts';
import { sendSms } from '../_shared/smsSend.ts';

const APP_URL = 'https://ontime.build';

// How long to wait before emailing the same person about the same kind of event again.
const THROTTLE_MINUTES = 15;

// Max people emailed for an org-wide alert (admins first).
const MAX_ORG_RECIPIENTS = 6;

type Category =
  | 'notify_inv_submitted'
  | 'notify_inv_approved'
  | 'notify_inv_rejected'
  | 'notify_inv_paid'
  | 'notify_wo_submitted'
  | 'notify_wo_approved'
  | 'notify_wo_rejected'
  | 'notify_wo_assigned'
  | 'notify_wo_input_requested'
  | 'notify_po'
  | 'notify_project_invite'
  | 'notify_join_request'
  | 'notify_estimate'
  | 'notify_field_report_reminder';

const CATEGORY_BY_TYPE: Record<string, Category> = {
  INVOICE_SUBMITTED: 'notify_inv_submitted',
  INVOICE_APPROVED: 'notify_inv_approved',
  INVOICE_REJECTED: 'notify_inv_rejected',
  INVOICE_PAID: 'notify_inv_paid',
  INVOICE_PAYMENT_SENT: 'notify_inv_paid',
  INVOICE_PAYMENT_CORRECTED: 'notify_inv_paid',
  INVOICE_PAYMENT_REMINDER: 'notify_inv_paid',
  INVOICE_CONFIRM_REMINDER: 'notify_inv_paid',
  CHANGE_SUBMITTED: 'notify_wo_submitted',
  CO_SHARED: 'notify_wo_assigned',
  CHANGE_APPROVED: 'notify_wo_approved',
  CHANGE_REJECTED: 'notify_wo_rejected',
  WORK_ORDER_ASSIGNED: 'notify_wo_input_requested',
  CO_CLOSED_FOR_PRICING: 'notify_wo_input_requested',
  FC_PRICING_SUBMITTED: 'notify_wo_assigned',
  PO_SENT: 'notify_po',
  PO_APPROVED: 'notify_po',
  PO_PENDING_APPROVAL: 'notify_po',
  PO_RETURNED: 'notify_po',
  PROJECT_INVITE: 'notify_project_invite',
  WORK_ITEM_INVITE: 'notify_project_invite',
  JOIN_REQUEST: 'notify_join_request',
  ESTIMATE_SUBMITTED: 'notify_estimate',
  ESTIMATE_APPROVED: 'notify_estimate',
  ESTIMATE_PARSED: 'notify_estimate',
  FIELD_REPORT_REMINDER: 'notify_field_report_reminder',
};

const CTA_BY_TYPE: Record<string, string> = {
  INVOICE_SUBMITTED: 'Review invoice',
  INVOICE_APPROVED: 'View invoice',
  INVOICE_REJECTED: 'Review and fix',
  INVOICE_PAID: 'View payment',
  INVOICE_PAYMENT_SENT: 'Confirm payment',
  INVOICE_PAYMENT_CORRECTED: 'View invoice',
  INVOICE_PAYMENT_REMINDER: 'Record payment',
  INVOICE_CONFIRM_REMINDER: 'Confirm payment',
  CHANGE_SUBMITTED: 'Review and approve',
  CO_SHARED: 'Open work order',
  CHANGE_APPROVED: 'View details',
  CHANGE_REJECTED: 'Review details',
  WORK_ORDER_ASSIGNED: 'Open work order',
  CO_CLOSED_FOR_PRICING: 'Submit pricing',
  FC_PRICING_SUBMITTED: 'Review pricing',
  PO_SENT: 'Open purchase order',
  PO_APPROVED: 'View purchase order',
  PO_PENDING_APPROVAL: 'Review and approve',
  PO_RETURNED: 'Revise purchase order',
  PROJECT_INVITE: 'View invitation',
  WORK_ITEM_INVITE: 'View invitation',
  JOIN_REQUEST: 'Review request',
  ESTIMATE_SUBMITTED: 'Review estimate',
  ESTIMATE_APPROVED: 'View estimate',
  ESTIMATE_PARSED: 'Review items',
  FIELD_REPORT_REMINDER: 'Open Field Reports',
};

interface TriggerBody {
  notification_id?: string;
  recipient_user_id?: string | null;
  recipient_org_id?: string | null;
  type?: string;
  title?: string;
  body?: string | null;
  entity_id?: string | null;
  action_url?: string | null;
}

interface ProjectIdentity {
  id: string;
  name: string;
  address: string;
}

function projectIdFromActionUrl(actionUrl?: string | null): string | null {
  const match = actionUrl?.match(/\/project\/([0-9a-f]{8}-[0-9a-f-]{27,})/i);
  return match?.[1] ?? null;
}

function formatProjectAddress(
  address: unknown,
  city?: string | null,
  state?: string | null,
  zip?: string | null,
): string {
  const objectAddress =
    address && typeof address === 'object' ? (address as Record<string, unknown>) : null;
  const street =
    typeof address === 'string'
      ? address
      : String(objectAddress?.street ?? objectAddress?.line1 ?? '').trim();
  const addressCity = String(objectAddress?.city ?? city ?? '').trim();
  const addressState = String(objectAddress?.state ?? state ?? '').trim();
  const addressZip = String(objectAddress?.zip ?? zip ?? '').trim();
  const locality = [addressCity, [addressState, addressZip].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');
  return [street, locality].filter(Boolean).join(', ');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const json = (payload: unknown, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  try {
    const supabase = serviceClient();

    const secret = req.headers.get('x-trigger-secret') ?? '';
    const [verification, payload] = await Promise.all([
      supabase.rpc('verify_notification_trigger_secret', { _candidate: secret }),
      req.json() as Promise<TriggerBody>,
    ]);
    if (verification.error || verification.data !== true) {
      return json({ error: 'unauthorized' }, 401);
    }
    const type = String(payload.type ?? '');
    const category = CATEGORY_BY_TYPE[type];
    if (!category) {
      return json({ skipped: 'type_not_emailable' });
    }

    // Field Report requests never fall back to default delivery. Resolve the saved
    // notification's current request setup before either outside channel runs.
    let fieldReportChannels: string[] | null = null;
    if (type === 'FIELD_REPORT_REMINDER') {
      if (!payload.notification_id) return json({ skipped: 'field_report_request_not_configured' });
      const setup = await supabase.rpc('field_report_notification_channels', {
        _notification_id: payload.notification_id,
      });
      if (setup.error || !Array.isArray(setup.data) || setup.data.length === 0) {
        return json({ skipped: 'field_report_request_not_configured' });
      }
      fieldReportChannels = setup.data;
    }

    // Resolve who should get the email.
    const userIds: string[] = [];
    if (payload.recipient_user_id) {
      userIds.push(payload.recipient_user_id);
    } else if (payload.recipient_org_id) {
      const { data: members } = await supabase
        .from('user_org_roles')
        .select('user_id, role')
        .eq('organization_id', payload.recipient_org_id);

      const sorted = (members ?? []).sort((a, b) => {
        const rank = (r: unknown) => (String(r ?? '').toLowerCase() === 'admin' ? 0 : 1);
        return rank(a.role) - rank(b.role);
      });
      for (const m of sorted) {
        if (m.user_id && !userIds.includes(m.user_id)) userIds.push(m.user_id);
        if (userIds.length >= MAX_ORG_RECIPIENTS) break;
      }
    }

    if (userIds.length === 0) {
      return json({ skipped: 'no_recipients' });
    }

    const actionUrl = payload.action_url
      ? `${APP_URL}${payload.action_url.startsWith('/') ? '' : '/'}${payload.action_url}`
      : `${APP_URL}/dashboard`;
    const projectId = projectIdFromActionUrl(payload.action_url);

    // Invoice PDF metadata and project identity are independent lookups.
    const [invoiceResult, projectResult] = await Promise.all([
      type.startsWith('INVOICE_') && payload.entity_id
        ? supabase.from('invoices').select('invoice_pdf_url').eq('id', payload.entity_id).maybeSingle()
        : Promise.resolve(null),
      projectId
        ? supabase.from('projects').select('id, name, address, city, state, zip').eq('id', projectId).maybeSingle()
        : Promise.resolve(null),
    ]);

    let invoicePdfUrl: string | null = null;
    const stored = (invoiceResult?.data as { invoice_pdf_url?: string | null } | null)?.invoice_pdf_url ?? null;
    invoicePdfUrl = stored;
    // Re-sign on every send so later emails (approved/paid) get a fresh 14-day link.
    const match = stored?.match(/\/object\/sign\/invoice-documents\/([^?]+)/);
    if (match) {
      const { data: signed } = await supabase.storage
        .from('invoice-documents')
        .createSignedUrl(decodeURIComponent(match[1]), 60 * 60 * 24 * 14);
      if (signed?.signedUrl) invoicePdfUrl = signed.signedUrl;
    }

    const project = projectResult?.data;
    const projectIdentity: ProjectIdentity | null = project
      ? {
          id: project.id,
          name: project.name,
          address: formatProjectAddress(project.address, project.city, project.state, project.zip),
        }
      : null;

    const results: Array<{ user_id: string; status: string }> = [];

    // Text messages require recorded consent for the current phone number, plus the personal
    // switches. Runs apart from email so neither channel's outcome affects the other.
    // A scheduled request carries the channels the asking company chose; other alerts have none.
    let deliveryChannels: string[] | null = fieldReportChannels;
    if (payload.notification_id && type !== 'FIELD_REPORT_REMINDER') {
      const { data: channelRow } = await supabase
        .from('notifications').select('delivery_channels').eq('id', payload.notification_id).maybeSingle();
      deliveryChannels = (channelRow as { delivery_channels?: string[] | null } | null)?.delivery_channels ?? null;
    }

    if (SMS_ALERT_TYPES.has(type) && payload.notification_id && channelAllowed(deliveryChannels, 'sms')) {
      await Promise.all(userIds.map(async (userId) => {
        try {
          const [settingsResult, profileResult] = await Promise.all([
            supabase.from('user_settings').select(`notify_sms, ${category}`).eq('user_id', userId).maybeSingle(),
            supabase.from('profiles').select('phone').eq('user_id', userId).maybeSingle(),
          ]);
          const settingsRow = (settingsResult.data ?? {}) as Record<string, boolean | null>;
          const profilePhone = (profileResult.data as { phone?: string | null } | null)?.phone;
          const normalizedPhone = normalizeUsPhone(profilePhone);
          let hasRecordedConsent = false;
          if (normalizedPhone && settingsRow.notify_sms !== false && settingsRow[category] !== false) {
            const consentResult = await supabase
              .from('sms_consents')
              .select('id')
              .eq('phone', normalizedPhone)
              .limit(1);
            if (consentResult.error) console.error('SMS consent lookup failed', consentResult.error);
            hasRecordedConsent = !consentResult.error && consentResult.data.length > 0;
          }
          const decision = smsEligibility(
            { notify_sms: settingsRow.notify_sms, category: settingsRow[category] },
            profilePhone,
            hasRecordedConsent,
          );
          if (!decision.send) {
            results.push({ user_id: userId, status: `sms_skipped:${decision.reason}` });
            return;
          }
          // Claim first: the unique (alert, person) row makes a repeat call a no-op.
          const claim = await supabase
            .from('notification_sms_log')
            .insert({
              notification_id: payload.notification_id,
              user_id: userId,
              notification_type: type,
              recipient_phone: decision.to,
              status: 'pending',
            })
            .select('id')
            .maybeSingle();
          if (claim.error || !claim.data) {
            results.push({ user_id: userId, status: 'sms_skipped:already_handled' });
            return;
          }
          const sent = await sendSms(decision.to, buildAlertSms(payload.title, actionUrl));
          await supabase
            .from('notification_sms_log')
            .update({
              status: sent.ok ? 'sent' : 'failed',
              provider_sid: sent.sid ?? null,
              reason: sent.ok ? null : `${sent.code ?? sent.status}: ${sent.detail ?? ''}`.slice(0, 300),
              updated_at: new Date().toISOString(),
            })
            .eq('id', claim.data.id);
          // 21610 = the person replied STOP to our number; honor it in their settings too.
          if (sent.code === 21610) {
            await supabase.from('user_settings').update({ notify_sms: false }).eq('user_id', userId);
          }
          results.push({ user_id: userId, status: sent.ok ? 'sms_sent' : 'sms_failed' });
        } catch (smsError) {
          console.error('notification sms failed', smsError);
          results.push({ user_id: userId, status: 'sms_failed' });
        }
      }));
    }
    if (!channelAllowed(deliveryChannels, 'email')) {
      return json({ results, skipped: 'email_not_requested' });
    }
    const cutoff = new Date(Date.now() - THROTTLE_MINUTES * 60_000).toISOString();

    await Promise.all(userIds.map(async (userId) => {
      const entityId = payload.entity_id ?? null;

      const logSkip = async (email: string, reason: string) => {
        await supabase.from('notification_email_log').insert({
          notification_id: payload.notification_id ?? null,
          user_id: userId,
          entity_id: entityId,
          recipient_email: email,
          notification_type: type,
          status: 'skipped',
          reason,
        });
        results.push({ user_id: userId, status: `skipped:${reason}` });
      };

      // Preferences, account lookup and duplicate check are independent. Running
      // them together removes three serial round trips per recipient.
      let throttleQuery = supabase
        .from('notification_email_log')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('notification_type', type)
        .eq('status', 'sent')
        .gte('created_at', cutoff);
      throttleQuery = entityId
        ? throttleQuery.eq('entity_id', entityId)
        : throttleQuery.is('entity_id', null);

      const [settingsResult, authUserResult, throttleResult] = await Promise.all([
        supabase.from('user_settings').select(`notify_email, ${category}`).eq('user_id', userId).maybeSingle(),
        supabase.auth.admin.getUserById(userId),
        throttleQuery,
      ]);

      const settingsRow = (settingsResult.data ?? {}) as Record<string, boolean | null>;
      if (settingsResult.error) throw settingsResult.error;
      if (settingsRow.notify_email === false) {
        await logSkip('', 'email_disabled');
        return;
      }
      if (settingsRow[category] === false) {
        await logSkip('', 'category_disabled');
        return;
      }

      if (authUserResult.error) throw authUserResult.error;
      const email = authUserResult.data.user?.email;
      if (!email || !authUserResult.data.user?.email_confirmed_at) {
        await logSkip(email ?? '', 'no_confirmed_email');
        return;
      }

      if (throttleResult.error) throw throttleResult.error;
      if ((throttleResult.count ?? 0) > 0) {
        await logSkip(email, 'throttled');
        return;
      }

      const heading = payload.title ?? 'Update on your project';
      const emailSubject = projectIdentity?.name
        ? `${projectIdentity.name} — ${heading}`
        : heading;
      const intro = payload.body ?? 'There is an update waiting for you in Ontime.Build.';
      const t = type.toUpperCase();
      const status: 'success' | 'danger' | 'warning' | 'info' =
        t.includes('APPROVED') || t.includes('PAID') || t.includes('ACCEPTED')
          ? 'success'
          : t.includes('REJECTED') || t.includes('DECLINED') || t.includes('WITHDRAWN')
            ? 'danger'
            : t.includes('REQUEST') || t.includes('SUBMITTED') || t.includes('ASSIGNED') || t.includes('REMINDER')
              ? 'warning'
              : 'info';
      const html = renderEmail({
        heading,
        intro,
        status,
        rows: projectIdentity
          ? [
              ['Project', projectIdentity.name],
              ['Project ID', projectIdentity.id.slice(0, 8).toUpperCase()],
              ['Address', projectIdentity.address],
            ]
          : [],
        ctaLabel: CTA_BY_TYPE[type] ?? 'Open in Ontime.Build',
        ctaUrl: actionUrl,
        secondaryLabel: invoicePdfUrl ? 'Download invoice PDF' : undefined,
        secondaryUrl: invoicePdfUrl ?? undefined,
        footnote:
          'You are receiving this because this action needs your attention. Manage which alerts are emailed to you in Settings → Notifications.',
      });


      const delivery = await queueEmail(supabase, {
        to: email,
        subject: emailSubject,
        html,
        text: [
          heading,
          '',
          intro,
          projectIdentity ? `Project: ${projectIdentity.name}` : '',
          projectIdentity ? `Project ID: ${projectIdentity.id.slice(0, 8).toUpperCase()}` : '',
          projectIdentity?.address ? `Address: ${projectIdentity.address}` : '',
          '',
          actionUrl,
        ].filter((line, index, lines) => line || lines[index - 1] !== '').join('\n'),
        label: `notification:${type}`,
        idempotencyKey: payload.notification_id
          ? alertIdempotencyKey(payload.notification_id, userId, type)
          : undefined,
      });

      if (!delivery.sent) {
        await logSkip(email, 'recipient_suppressed');
        return;
      }

      await supabase.from('notification_email_log').insert({
        notification_id: payload.notification_id ?? null,
        user_id: userId,
        entity_id: entityId,
        recipient_email: email,
        notification_type: type,
        status: 'sent',
      });
      results.push({ user_id: userId, status: 'sent' });
    }));

    return json({ ok: true, type, results });
  } catch (err) {
    console.error('send-notification-email failed', err);
    return json({ error: err instanceof Error ? err.message : 'unknown' }, 500);
  }
});
