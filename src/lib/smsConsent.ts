/** Bump the version whenever the wording below changes; both are saved with every consent. */
export const SMS_DISCLOSURE_VERSION = '2026-12-09';

export const SMS_DISCLOSURE_TEXT =
  'I agree to receive recurring operational text messages from OnTime Build at the mobile number ' +
  'provided above, including Field Report reminders, invoice requests, and work order, change order ' +
  'and approval updates. Message frequency varies. Message and data rates may apply. Reply STOP to ' +
  'unsubscribe or HELP for help. Consent is not a condition of purchase.';

export const SMS_CONSENT_SOURCE_PAGE = '/sms-consent';

/** US mobile number as +1XXXXXXXXXX, or null when it is not a valid 10-digit number. */
export function normalizeConsentPhone(input: string): string | null {
  let digits = (input ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) ? `+1${digits}` : null;
}

export interface SmsConsentForm {
  fullName: string;
  phone: string;
  consented: boolean;
}

export type SmsConsentErrors = Partial<Record<'fullName' | 'phone' | 'consented', string>>;

/** The form can be submitted only with a name, a valid mobile number and the box checked. */
export function validateSmsConsent(form: SmsConsentForm): SmsConsentErrors {
  const errors: SmsConsentErrors = {};
  const name = form.fullName.trim();
  if (name.length < 2) errors.fullName = 'Enter your full name.';
  else if (name.length > 100) errors.fullName = 'Name must be 100 characters or fewer.';
  if (!normalizeConsentPhone(form.phone)) errors.phone = 'Enter a valid 10-digit US mobile number.';
  if (!form.consented) errors.consented = 'Check the box to agree to receive text messages.';
  return errors;
}
