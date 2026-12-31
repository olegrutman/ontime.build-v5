/**
 * Rules for push alerts on the phone app: who gets one, what it says and what each phone is sent.
 * Pure, so the rules are tested without a phone or a push service.
 */
import type { NotificationKey } from "./accountView";
import { alertPath } from "./api-schemas/alerts";

/** The Notifications switch each alert type sits under, the same grouping the email sender uses. A type without one has no switch. */
export const PUSH_CATEGORY_BY_TYPE: Record<string, NotificationKey> = {
  INVOICE_SUBMITTED: "notify_inv_submitted",
  INVOICE_APPROVED: "notify_inv_approved",
  INVOICE_REJECTED: "notify_inv_rejected",
  INVOICE_PAID: "notify_inv_paid",
  INVOICE_PAYMENT_SENT: "notify_inv_paid",
  INVOICE_PAYMENT_CORRECTED: "notify_inv_paid",
  INVOICE_PAYMENT_REMINDER: "notify_inv_paid",
  INVOICE_CONFIRM_REMINDER: "notify_inv_paid",
  CHANGE_SUBMITTED: "notify_wo_submitted",
  CO_SHARED: "notify_wo_assigned",
  CHANGE_APPROVED: "notify_wo_approved",
  CHANGE_REJECTED: "notify_wo_rejected",
  WORK_ORDER_ASSIGNED: "notify_wo_input_requested",
  CO_CLOSED_FOR_PRICING: "notify_wo_input_requested",
  FC_PRICING_SUBMITTED: "notify_wo_assigned",
  PO_SENT: "notify_po",
  PO_APPROVED: "notify_po",
  PO_PENDING_APPROVAL: "notify_po",
  PO_RETURNED: "notify_po",
  PROJECT_INVITE: "notify_project_invite",
  WORK_ITEM_INVITE: "notify_project_invite",
  JOIN_REQUEST: "notify_join_request",
  ESTIMATE_SUBMITTED: "notify_estimate",
  ESTIMATE_APPROVED: "notify_estimate",
  ESTIMATE_PARSED: "notify_estimate",
  FIELD_REPORT_REMINDER: "notify_field_report_reminder",
};

/** An alert older than this is not pushed: a late push about something already seen is noise. */
export const PUSH_MAX_AGE_MS = 15 * 60 * 1000;

export type PushSettings = Partial<Record<NotificationKey, boolean | null>> | null | undefined;

/** Every switch is on until the person turns it off: push goes out unless the phone switch or the alert's own switch is off. */
export function shouldPush(settings: PushSettings, type: string): boolean {
  if (settings?.notify_push === false) return false;
  const category = PUSH_CATEGORY_BY_TYPE[type];
  return !category || settings?.[category] !== false;
}

export function isFreshEnough(createdAt: string | null | undefined, now: number): boolean {
  const made = createdAt ? Date.parse(createdAt) : NaN;
  return Number.isFinite(made) && now - made <= PUSH_MAX_AGE_MS;
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

export type PushAlert = { id: string; type: string; title: string; body: string | null; action_url: string | null };

/** What the lock screen shows, and what the app gets when the alert is tapped. */
export function pushContent(alert: PushAlert) {
  const body = alert.body?.replace(/\s+/g, " ").trim() ?? "";
  return {
    title: clip(alert.title.replace(/\s+/g, " ").trim() || "Ontime.Build", 110),
    body: clip(body, 240),
    // `id` and `path` are read by installed apps: add fields, never rename these.
    data: { id: alert.id, path: alertPath(alert.type, alert.action_url), lov: { kind: "alert" } },
  };
}

/** Apple's payload. The app reads its data from `body`. */
export function apnsPayload(alert: PushAlert) {
  const content = pushContent(alert);
  return {
    aps: { alert: content.body ? { title: content.title, body: content.body } : { title: content.title }, sound: "default", "thread-id": "alerts" },
    body: content.data,
  };
}

/** Android's message: data only, so the app draws it the same way whether it is open, in the background or closed. */
export function fcmMessage(token: string, alert: PushAlert) {
  const content = pushContent(alert);
  return {
    message: {
      token,
      data: { title: content.title, message: content.body, body: JSON.stringify(content.data), channelId: "alert", tag: alert.id },
      android: { priority: "HIGH" },
    },
  };
}

/** A phone's push address that will never work again: forget the phone. */
export function apnsTokenIsDead(status: number, reason: string): boolean {
  return status === 410 || (status === 400 && (reason === "BadDeviceToken" || reason === "DeviceTokenNotForTopic"));
}

/** A token made by a test build only answers on Apple's test service, and the other way round. */
export function apnsWrongService(status: number, reason: string): boolean {
  return status === 400 && reason === "BadDeviceToken";
}

export function fcmTokenIsDead(status: number, body: string): boolean {
  return status === 404 || (status === 400 && /INVALID_ARGUMENT|UNREGISTERED/.test(body) && /token|registration/i.test(body));
}
