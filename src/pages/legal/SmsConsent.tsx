import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  SMS_CONSENT_SOURCE_PAGE,
  SMS_DISCLOSURE_TEXT,
  SMS_DISCLOSURE_VERSION,
  normalizeConsentPhone,
  validateSmsConsent,
  type SmsConsentErrors,
} from '@/lib/smsConsent';
import { LegalLayout } from './LegalLayout';

export default function SmsConsent() {
  const { profile } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [consented, setConsented] = useState(false);
  const [errors, setErrors] = useState<SmsConsentErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [savedPhone, setSavedPhone] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    const accountName = profile.full_name?.trim() ||
      [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim();
    setFullName(current => current.trim() ? current : accountName);
    setPhone(current => current.trim() ? current : profile.phone || '');
  }, [profile]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const found = validateSmsConsent({ fullName, phone, consented });
    setErrors(found);
    setFailed(false);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    const { error } = await supabase.rpc('record_sms_consent', {
      _full_name: fullName.trim(),
      _phone: normalizeConsentPhone(phone)!,
      _consented: true,
      _disclosure_version: SMS_DISCLOSURE_VERSION,
      _disclosure_text: SMS_DISCLOSURE_TEXT,
      _source_page: SMS_CONSENT_SOURCE_PAGE,
      _user_agent: navigator.userAgent,
    });
    setSubmitting(false);
    if (error) {
      setFailed(true);
      return;
    }
    setSavedPhone(phone.trim());
  };

  return (
    <LegalLayout
      title="Text Message Sign-Up"
      description="Sign up for OnTime Build operational text messages. Enter your mobile number, review the SMS disclosures, privacy policy and terms, and agree without signing in."
      path="/sms-consent"
      updated="December 9, 2026"
    >
      <p>
        OnTime Build sends non-marketing text messages about your active construction projects:
        Field Report reminders, invoice requests, and work order, change order and approval updates.
      </p>

      <section aria-labelledby="sms-subscribe-heading" className="border-y border-border py-6 space-y-5">
        <h2 id="sms-subscribe-heading">Sign up for project texts</h2>

        {savedPhone ? (
          <div role="status" className="flex items-start gap-3">
            <CheckCircle2 aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-primary" />
            <p className="min-w-0">
              <strong>You're signed up.</strong> Your consent to receive OnTime Build text messages
              at <strong>{savedPhone}</strong> has been recorded. Reply STOP to any message to
              unsubscribe, or HELP for help.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="sms-full-name">Full name</Label>
              <Input
                id="sms-full-name"
                name="name"
                autoComplete="name"
                maxLength={100}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                aria-invalid={!!errors.fullName}
                aria-describedby={errors.fullName ? 'sms-full-name-error' : undefined}
              />
              {errors.fullName && (
                <p id="sms-full-name-error" className="text-sm text-destructive">{errors.fullName}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="sms-phone">Mobile phone number</Label>
              <Input
                id="sms-phone"
                name="tel"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="(555) 555-0123"
                maxLength={20}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-invalid={!!errors.phone}
                aria-describedby={errors.phone ? 'sms-phone-error' : undefined}
              />
              {errors.phone && (
                <p id="sms-phone-error" className="text-sm text-destructive">{errors.phone}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-start gap-3">
                <Checkbox
                  id="sms-consent"
                  checked={consented}
                  onCheckedChange={(value) => setConsented(value === true)}
                  aria-describedby={errors.consented ? 'sms-consent-error' : undefined}
                  className="mt-1"
                />
                <label htmlFor="sms-consent" className="min-w-0 cursor-pointer">
                  {SMS_DISCLOSURE_TEXT}
                </label>
              </div>
              {errors.consented && (
                <p id="sms-consent-error" className="text-sm text-destructive">{errors.consented}</p>
              )}
            </div>

            <p>
              Read our <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms of Service</a>.
              Mobile numbers and SMS opt-in consent are not shared with third parties or affiliates
              for marketing or promotional purposes.
            </p>

            <Button type="submit" disabled={submitting} className="h-auto min-h-11 py-3">
              <MessageSquare aria-hidden="true" /> {submitting ? 'Saving…' : 'Agree and subscribe'}
            </Button>
            {failed && (
              <p role="alert" className="text-sm text-destructive">
                We couldn't save your sign-up. Check your details and try again.
              </p>
            )}
          </form>
        )}
      </section>

      <h2>Cancel or get help</h2>
      <p>
        Reply <strong>STOP</strong> to stop receiving texts. Reply <strong>HELP</strong> for help,
        or contact <a href="mailto:hello@ontime.build">hello@ontime.build</a>. You can also text{' '}
        <strong>START</strong> to <strong>(970) 455-0140</strong> to subscribe again after stopping.
      </p>
    </LegalLayout>
  );
}
