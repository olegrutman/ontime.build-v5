/**
 * Delivers one saved alert to the recipient's registered phones. Called by the database right after the alert is
 * saved (see enqueue_phone_push), with the one-time code the database made for it.
 */
import type { NotificationKey } from "./accountView";
import { apnsPayload, apnsTokenIsDead, apnsWrongService, fcmMessage, fcmTokenIsDead, isFreshEnough, PUSH_CATEGORY_BY_TYPE, shouldPush, type PushAlert } from "./phonePushRules";

const APNS_LIVE = "https://api.push.apple.com";
const APNS_TEST = "https://api.sandbox.push.apple.com";
const FCM_GATEWAY = "https://connector-gateway.lovable.dev/firebase_messaging/v1/projects/_/messages:send";
const DEFAULT_BUNDLE_ID = "app.ontimebuildv5.t78wkt";
const MAX_PHONES = 200;

type Device = { id: string; user_id: string; platform: string; token: string; apns_sandbox: boolean | null };
type Sent = { ok: true; sandbox?: boolean } | { ok: false; dead: boolean; error: string };

const base64url = (bytes: Uint8Array | string) => {
  const raw = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  let text = "";
  for (const byte of raw) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

// A finished sign-in token for Apple, good for under an hour; never a pending promise.
let appleToken: { value: string; made: number; key: string } | null = null;

async function appleSignIn(): Promise<{ token: string; topic: string } | null> {
  const key = process.env["APNS_AUTH_KEY"];
  const keyId = process.env["APNS_KEY_ID"];
  const teamId = process.env["APNS_TEAM_ID"];
  if (!key || !keyId || !teamId) return null;
  const topic = process.env["APNS_BUNDLE_ID"] || DEFAULT_BUNDLE_ID;
  const now = Math.floor(Date.now() / 1000);
  const cacheKey = `${keyId}:${teamId}`;
  if (appleToken && appleToken.key === cacheKey && now - appleToken.made < 40 * 60) return { token: appleToken.value, topic };
  const der = Uint8Array.from(atob(key.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "")), (char) => char.charCodeAt(0));
  const signer = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const unsigned = `${base64url(JSON.stringify({ alg: "ES256", kid: keyId }))}.${base64url(JSON.stringify({ iss: teamId, iat: now }))}`;
  const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signer, new TextEncoder().encode(unsigned)));
  appleToken = { value: `${unsigned}.${base64url(signature)}`, made: now, key: cacheKey };
  return { token: appleToken.value, topic };
}

async function sendApple(device: Device, alert: PushAlert, apple: { token: string; topic: string }): Promise<Sent> {
  // Try the service the phone last answered on; a phone never seen before starts on the live one.
  const order = device.apns_sandbox ? [true, false] : [false, true];
  let last = "no answer";
  for (const sandbox of order) {
    const response = await fetch(`${sandbox ? APNS_TEST : APNS_LIVE}/3/device/${encodeURIComponent(device.token)}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${apple.token}`,
        "apns-topic": apple.topic,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "apns-collapse-id": alert.id,
        "apns-expiration": String(Math.floor(Date.now() / 1000) + 24 * 60 * 60),
        "content-type": "application/json",
      },
      body: JSON.stringify(apnsPayload(alert)),
    });
    if (response.ok) return { ok: true, sandbox };
    const text = await response.text();
    let reason = "";
    try {
      reason = String((JSON.parse(text) as { reason?: unknown }).reason ?? "");
    } catch {
      reason = "";
    }
    last = `${response.status}: ${reason || text.slice(0, 200)}`;
    if (apnsWrongService(response.status, reason)) continue;
    return { ok: false, dead: apnsTokenIsDead(response.status, reason), error: last };
  }
  // Refused by both of Apple's services: the address is no good.
  return { ok: false, dead: true, error: last };
}

async function sendAndroid(device: Device, alert: PushAlert, keys: { lovable: string; connection: string }): Promise<Sent> {
  const response = await fetch(FCM_GATEWAY, {
    method: "POST",
    headers: { Authorization: `Bearer ${keys.lovable}`, "X-Connection-Api-Key": keys.connection, "Content-Type": "application/json" },
    body: JSON.stringify(fcmMessage(device.token, alert)),
  });
  if (response.ok) return { ok: true };
  const text = await response.text();
  return { ok: false, dead: fcmTokenIsDead(response.status, text), error: `${response.status}: ${text.slice(0, 300)}` };
}

export type PhonePushResult = { status: number; body: Record<string, unknown> };

export async function deliverPhonePush(notificationId: string, nonce: string, now = Date.now()): Promise<PhonePushResult> {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

  // Only the database knows this alert's one-time code.
  const ticket = await db.from("phone_push_outbox").select("notification_id").eq("notification_id", notificationId).eq("nonce", nonce).maybeSingle();
  if (ticket.error) throw ticket.error;
  if (!ticket.data) return { status: 401, body: { error: "unauthorized" } };

  const finish = async (body: Record<string, unknown>): Promise<PhonePushResult> => {
    await db.from("phone_push_outbox").delete().eq("notification_id", notificationId);
    // Codes nobody collected (the server was unreachable) are swept up here.
    await db.from("phone_push_outbox").delete().lt("created_at", new Date(now - 24 * 60 * 60 * 1000).toISOString());
    return { status: 200, body };
  };

  const saved = await db.from("notifications").select("id, type, title, body, action_url, recipient_user_id, recipient_org_id, created_at").eq("id", notificationId).maybeSingle();
  if (saved.error) throw saved.error;
  const row = saved.data;
  if (!row) return finish({ skipped: "alert_gone" });
  if (!isFreshEnough(row.created_at, now)) return finish({ skipped: "too_old" });
  const alert: PushAlert = { id: row.id, type: String(row.type), title: row.title, body: row.body, action_url: row.action_url };

  // A Field Report request goes out only while its company's request setup is current, as for email and text.
  if (alert.type === "FIELD_REPORT_REMINDER") {
    const setup = await db.rpc("field_report_notification_channels", { _notification_id: alert.id });
    if (setup.error || !Array.isArray(setup.data) || setup.data.length === 0) return finish({ skipped: "field_report_request_not_configured" });
  }

  let userIds: string[] = [];
  if (row.recipient_user_id) userIds = [row.recipient_user_id];
  else if (row.recipient_org_id) {
    const members = await db.from("user_org_roles").select("user_id").eq("organization_id", row.recipient_org_id);
    if (members.error) throw members.error;
    userIds = [...new Set((members.data ?? []).map((member) => member.user_id))];
  }
  if (userIds.length === 0) return finish({ skipped: "no_recipient" });

  const category = PUSH_CATEGORY_BY_TYPE[alert.type];
  const [phones, choices] = await Promise.all([
    db.from("phone_push_devices").select("id, user_id, platform, token, apns_sandbox").in("user_id", userIds).order("last_seen_at", { ascending: false }).limit(MAX_PHONES),
    db.from("user_settings").select(category ? `user_id, notify_push, ${category}` : "user_id, notify_push").in("user_id", userIds),
  ]);
  if (phones.error) throw phones.error;
  if (choices.error) throw choices.error;
  const settings = new Map<string, Partial<Record<NotificationKey, boolean | null>>>();
  for (const choice of (choices.data ?? []) as unknown as ({ user_id: string } & Partial<Record<NotificationKey, boolean | null>>)[]) settings.set(choice.user_id, choice);
  const wanted = ((phones.data ?? []) as Device[]).filter((phone) => shouldPush(settings.get(phone.user_id), alert.type));
  if (wanted.length === 0) return finish({ sent: 0, skipped: "no_phone_wants_it" });

  const apple = await appleSignIn();
  const lovable = process.env["LOVABLE_API_KEY"];
  const connection = process.env["FIREBASE_MESSAGING_API_KEY"];
  const android = lovable && connection ? { lovable, connection } : null;

  const counts = { sent: 0, failed: 0, already: 0, notSetUp: 0, forgotten: 0 };
  const deliver = async (device: Device) => {
    const isApple = device.platform === "ios";
    // The push service for this kind of phone has not been connected yet: nothing to claim, nothing sent.
    if (isApple ? !apple : !android) {
      counts.notSetUp += 1;
      return;
    }
    // Claim first: a second call for the same alert finds the row and stops, so no phone buzzes twice.
    const claim = await db.from("notification_deliveries").insert({ notification_id: alert.id, subscription_id: device.id, channel: "phone", status: "sending" }).select("id").single();
    if (claim.error || !claim.data) {
      counts.already += 1;
      return;
    }
    let result: Sent;
    try {
      result = isApple ? await sendApple(device, alert, apple!) : await sendAndroid(device, alert, android!);
    } catch (error) {
      result = { ok: false, dead: false, error: error instanceof Error ? error.message : "request failed" };
    }
    if (result.ok) {
      counts.sent += 1;
      await db.from("notification_deliveries").update({ status: "sent" }).eq("id", claim.data.id);
      if (isApple && result.sandbox !== undefined && result.sandbox !== (device.apns_sandbox ?? false)) {
        await db.from("phone_push_devices").update({ apns_sandbox: result.sandbox }).eq("id", device.id);
      }
      return;
    }
    counts.failed += 1;
    console.error(`[phone-push] ${device.platform} delivery failed: ${result.error}`);
    await db.from("notification_deliveries").update({ status: "failed", error: result.error.slice(0, 500) }).eq("id", claim.data.id);
    if (result.dead) {
      counts.forgotten += 1;
      await db.from("phone_push_devices").delete().eq("id", device.id);
    }
  };
  // Four phones at a time: each makes one request at once, well inside the server's limit of six.
  for (let start = 0; start < wanted.length; start += 4) await Promise.all(wanted.slice(start, start + 4).map(deliver));

  return finish(counts);
}
