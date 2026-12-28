import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import {
  SMS_DISCLOSURE_TEXT,
  SMS_DISCLOSURE_VERSION,
  normalizeConsentPhone,
  validateSmsConsent,
  type SmsConsentErrors,
} from '@/lib/smsConsent';

interface SmsConsentFormProps {
  /** Keeps field ids unique when the page and the pop-up are both mounted. */
  idPrefix: string;
  /** Saved with the consent record so each sign-up shows where it was given. */
  sourcePage: string;
  prefillName?: string | undefined;
  prefillPhone?: string | undefined;
  /** Called after the consent record is saved, with the number as typed and as stored. */
  onSaved: (displayPhone: string, normalizedPhone: string) => void | Promise<void>;
  /** Extra control beside the submit button, such as "Not now". */
  secondaryAction?: ReactNode | undefined;
}

/**
 * The one text-message consent form: name, mobile number, an always-unchecked consent box with the
 * full disclosure, and the policy links. Prefilled details never check the box.
 */
export function SmsConsentForm({
  idPrefix,
  sourcePage,
  prefillName,
  prefillPhone,
  onSaved,
  secondaryAction,
}: SmsConsentFormProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [consented, setConsented] = useState(false);
  const [errors, setErrors] = useState<SmsConsentErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);

  // Fill in account details only while the fields are still empty, so typed entries are kept.
  useEffect(() => {
    if (prefillName) setFullName(current => (current.trim() ? current : prefillName));
    if (prefillPhone) setPhone(current => (current.trim() ? current : prefillPhone));
  }, [prefillName, prefillPhone]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateSmsConsent({ fullName, phone, consented });
    setErrors(found);
    setFailed(false);
    if (Object.keys(found).length > 0) return;

    const normalized = normalizeConsentPhone(phone)!;
    setSubmitting(true);
    const { error } = await supabase.rpc('record_sms_consent', {
      _full_name: fullName.trim(),
      _phone: normalized,
      _consented: true,
      _disclosure_version: SMS_DISCLOSURE_VERSION,
      _disclosure_text: SMS_DISCLOSURE_TEXT,
      _source_page: sourcePage,
      _user_agent: navigator.userAgent,
    });
    if (error) {
      setSubmitting(false);
      setFailed(true);
      return;
    }
    try {
      await onSaved(phone.trim(), normalized);
    } finally {
      setSubmitting(false);
    }
  };

  const id = (name: string) => `${idPrefix}-${name}`;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor={id('full-name')}>Full name</Label>
        <Input
          id={id('full-name')}
          name="name"
          autoComplete="name"
          maxLength={100}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          aria-invalid={!!errors.fullName}
          aria-describedby={errors.fullName ? id('full-name-error') : undefined}
        />
        {errors.fullName && (
          <p id={id('full-name-error')} className="text-sm text-destructive">{errors.fullName}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor={id('phone')}>Mobile phone number</Label>
        <Input
          id={id('phone')}
          name="tel"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(555) 555-0123"
          maxLength={20}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={!!errors.phone}
          aria-describedby={errors.phone ? id('phone-error') : undefined}
        />
        {errors.phone && (
          <p id={id('phone-error')} className="text-sm text-destructive">{errors.phone}</p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-start gap-3">
          <Checkbox
            id={id('consent')}
            checked={consented}
            onCheckedChange={(value) => setConsented(value === true)}
            aria-describedby={errors.consented ? id('consent-error') : undefined}
            className="mt-1 shrink-0"
          />
          <label htmlFor={id('consent')} className="min-w-0 cursor-pointer">
            {SMS_DISCLOSURE_TEXT}
          </label>
        </div>
        {errors.consented && (
          <p id={id('consent-error')} className="text-sm text-destructive">{errors.consented}</p>
        )}
      </div>

      <p>
        Read our{' '}
        <a href="/privacy" target="_blank" rel="noopener" className="underline">Privacy Policy</a> and{' '}
        <a href="/terms" target="_blank" rel="noopener" className="underline">Terms of Service</a>.
        Mobile numbers and SMS opt-in consent are not shared with third parties or affiliates
        for marketing or promotional purposes.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button type="submit" disabled={submitting} className="h-auto min-h-11 py-3">
          <MessageSquare aria-hidden="true" /> {submitting ? 'Saving…' : 'Agree and subscribe'}
        </Button>
        {secondaryAction}
      </div>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          We couldn't save your sign-up. Check your details and try again.
        </p>
      )}
    </form>
  );
}
