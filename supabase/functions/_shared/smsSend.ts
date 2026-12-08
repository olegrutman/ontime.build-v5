// Sends one text through the Twilio connector gateway. Kept apart from sms.ts so
// the pure rules there can be unit-tested outside Deno.

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/twilio';

export interface SmsResult {
  ok: boolean;
  sid?: string;
  status: number;
  /** Twilio error code, e.g. 21610 when the person replied STOP. */
  code?: number;
  detail?: string;
}

export async function sendSms(to: string, body: string): Promise<SmsResult> {
  const lovableKey = Deno.env.get('LOVABLE_API_KEY');
  const twilioKey = Deno.env.get('TWILIO_API_KEY');
  const from = Deno.env.get('TWILIO_FROM_NUMBER');
  if (!lovableKey || !twilioKey || !from) {
    return { ok: false, status: 0, detail: 'sms_not_configured' };
  }
  const response = await fetch(`${GATEWAY_URL}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      'X-Connection-Api-Key': twilioKey,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: to, From: from, Body: body }),
  });
  const text = await response.text();
  let parsed: { sid?: string; code?: number; message?: string } = {};
  try {
    parsed = JSON.parse(text);
  } catch {
    // keep the raw text as detail
  }
  if (!response.ok) {
    console.error(`Twilio send failed [${response.status}]: ${text}`);
    return { ok: false, status: response.status, code: parsed.code, detail: (parsed.message ?? text).slice(0, 300) };
  }
  return { ok: true, status: response.status, sid: parsed.sid };
}
