// Text-message rules for alerts (who gets one, and what it says).
// Dependency-free helpers (normalizeUsPhone, buildAlertSms, smsEligibility) are
// unit-tested from src/test; the network call lives in smsSend.ts.

// Alert types that may also go out as a text. Texts are reserved for
// time-sensitive field prompts; everything else stays email + in-app.
export const SMS_ALERT_TYPES: ReadonlySet<string> = new Set(['FIELD_REPORT_REMINDER']);

export const SMS_MAX_LENGTH = 300;
// Non-secret service identifier: route every text through the verified campaign.
export const SMS_MESSAGING_SERVICE_SID = 'MG9bb742c815aa7f815ce07056eceebae4';

/** Twilio's form-encoded API uses MessagingServiceSid (not the SDK's snake_case key). */
export function buildSmsRequestBody(to: string, body: string): URLSearchParams {
  return new URLSearchParams({ To: to, MessagingServiceSid: SMS_MESSAGING_SERVICE_SID, Body: body });
}

const SMS_PREFIX = 'Ontime.Build: ';
const SMS_STOP = 'Reply STOP to opt out.';

/** US/Canada numbers only: returns +1XXXXXXXXXX, or null when it is not a valid 10-digit number. */
export function normalizeUsPhone(raw: string | null | undefined): string | null {
  const digits = String(raw ?? '').replace(/\D/g, '');
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (ten.length !== 10) return null;
  // Area code and exchange never start with 0 or 1.
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(ten)) return null;
  return `+1${ten}`;
}

/** Short text: brand, alert title, direct link, opt-out wording. The link and STOP line are never cut. */
export function buildAlertSms(title: string | null | undefined, url: string): string {
  const tail = ` ${url}\n${SMS_STOP}`;
  let headline = String(title ?? '').replace(/\s+/g, ' ').trim() || 'You have a reminder';
  const room = SMS_MAX_LENGTH - SMS_PREFIX.length - tail.length;
  if (headline.length > room) headline = `${headline.slice(0, Math.max(room - 1, 0)).trimEnd()}…`;
  return `${SMS_PREFIX}${headline}${tail}`;
}

export type SmsDecision = { send: true; to: string } | { send: false; reason: string };

/** Texts require affirmative consent for the current number, plus both notification switches. */
export function smsEligibility(
  settings: { notify_sms?: boolean | null; category?: boolean | null } | null | undefined,
  phone: string | null | undefined,
  hasRecordedConsent: boolean,
): SmsDecision {
  if (settings?.notify_sms === false) return { send: false, reason: 'sms_turned_off' };
  if (settings?.category === false) return { send: false, reason: 'category_disabled' };
  const to = normalizeUsPhone(phone);
  if (!to) return { send: false, reason: 'no_valid_phone' };
  if (!hasRecordedConsent) return { send: false, reason: 'no_recorded_consent' };
  return { send: true, to };
}

/** A notification can limit outside delivery to the channels its sender chose; no list leaves both open. */
export function channelAllowed(channels: readonly string[] | null | undefined, channel: 'email' | 'sms'): boolean {
  return !Array.isArray(channels) || channels.includes(channel);
}
