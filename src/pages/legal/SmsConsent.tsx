import { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { smsConsentLink } from '@/lib/smsConsent';
import { LegalLayout } from './LegalLayout';

export default function SmsConsent() {
  const [consented, setConsented] = useState(false);
  const subscribeLink = smsConsentLink(consented);

  return (
    <LegalLayout
      title="Text Message Consent"
      description="Opt in to OnTime Build operational text messages. Review SMS disclosures, privacy, terms, and START, STOP and HELP instructions without signing in."
      path="/sms-consent"
      updated="December 8, 2026"
    >
      <p>
        OnTime Build sends non-marketing text messages about your active construction projects:
        Field Report reminders, invoice requests, and work order, change order and approval updates.
      </p>

      <section aria-labelledby="sms-subscribe-heading" className="border-y border-border py-6 space-y-5">
        <h2 id="sms-subscribe-heading">Subscribe to project texts</h2>
        <div className="flex items-start gap-3">
          <Checkbox
            id="sms-consent"
            checked={consented}
            onCheckedChange={(value) => setConsented(value === true)}
            className="mt-1"
          />
          <label htmlFor="sms-consent" className="min-w-0 cursor-pointer">
            I agree to receive recurring operational text messages from OnTime Build at the mobile
            number I use to send START. Message frequency varies. Message and data rates may apply.
            Reply STOP to unsubscribe or HELP for help. Consent is not a condition of purchase.
          </label>
        </div>
        <p>
          Read our <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms of Service</a>.
          Mobile numbers and SMS opt-in consent are not shared with third parties or affiliates
          for marketing or promotional purposes.
        </p>
        <div>
          {subscribeLink ? (
            <Button asChild className="h-auto min-h-11 py-3">
              <a href={subscribeLink} className="no-underline">
                <MessageSquare aria-hidden="true" /> Text START to subscribe
              </a>
            </Button>
          ) : (
            <Button disabled className="h-auto min-h-11 py-3">
              <MessageSquare aria-hidden="true" /> Text START to subscribe
            </Button>
          )}
        </div>
        <p>
          The button opens a text addressed to <strong>(970) 455-0140</strong> with the word{' '}
          <strong>START</strong>. Send that text to complete your keyword opt-in. Checking the box
          or opening the text does not subscribe you or send a message automatically.
        </p>
        <p>
          On a computer, send <strong>START</strong> from your phone to <strong>(970) 455-0140</strong>.
          Use the mobile number saved in your OnTime Build profile to receive messages about your
          account. If you previously turned Text Notifications off, enable them in your account
          settings as well.
        </p>
      </section>

      <h2>Cancel or get help</h2>
      <p>
        Reply <strong>STOP</strong> to stop receiving texts. Reply <strong>HELP</strong> for help,
        or contact <a href="mailto:hello@ontime.build">hello@ontime.build</a>.
        Carrier registration and delivery availability may affect when texts can be delivered.
      </p>
    </LegalLayout>
  );
}