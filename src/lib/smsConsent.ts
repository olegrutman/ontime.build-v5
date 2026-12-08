/** Keyword opt-in is recorded by Twilio only when the person sends START. */
export function smsConsentLink(consented: boolean): string | null {
  return consented ? 'sms:+19704550140?body=START' : null;
}