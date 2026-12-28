import { supabase } from '@/integrations/supabase/client';

interface CONotificationPayload {
  /** Leave null to alert the whole recipient organization. */
  recipient_user_id?: string | null | undefined;
  recipient_org_id: string;
  co_id: string;
  project_id: string;
  type: string;
  title: string;
  body: string;
  amount?: number | undefined;
}

export async function sendCONotification(payload: CONotificationPayload): Promise<boolean> {
  try {
    const { error } = await supabase.from('notifications').insert([{
      recipient_user_id: payload.recipient_user_id ?? null,
      recipient_org_id: payload.recipient_org_id,
      type: payload.type as any,
      title: payload.title,
      body: payload.body,
      entity_type: 'change_order',
      entity_id: payload.co_id,
      action_url: `/project/${payload.project_id}/change-orders/${payload.co_id}`,
      is_read: false,
    }]);

    if (error) {
      console.warn('Notification insert failed:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Notification send failed:', err);
    return false;
  }
}

export { buildCONotification } from '@/lib/coNotificationText';
