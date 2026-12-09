import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { SmsConsentForm } from '@/components/sms/SmsConsentForm';
import { useAuth } from '@/hooks/useAuth';
import { SMS_CONSENT_SOURCE_PAGE } from '@/lib/smsConsent';
import { LegalLayout } from './LegalLayout';

export default function SmsConsent() {
  const { profile } = useAuth();
  const [savedPhone, setSavedPhone] = useState<string | null>(null);
  const accountName = profile
    ? profile.full_name?.trim() || [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim()
    : '';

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
          <SmsConsentForm
            idPrefix="sms"
            sourcePage={SMS_CONSENT_SOURCE_PAGE}
            prefillName={accountName}
            prefillPhone={profile?.phone || ''}
            onSaved={(displayPhone) => setSavedPhone(displayPhone)}
          />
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
