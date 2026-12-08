import { LegalLayout } from './LegalLayout';

export default function PrivacyPolicy() {
  return (
    <LegalLayout
      title="Privacy Policy"
      description="How Ontime.Build collects, uses, stores, and protects information across the multi-party construction operations platform."
      path="/privacy"
      updated="December 8, 2026"
    >
      <p>
        This Privacy Policy explains how Ontime.Build ("Ontime", "we", "us") collects, uses, and protects information when you use our construction operations platform connecting General Contractors, Subcontractors, Crews, and Suppliers.
      </p>

      <h2>1. Information we collect</h2>
      <ul>
        <li><strong>Account data:</strong> name, email, phone, organization, role, and profile details you provide.</li>
        <li><strong>Project data:</strong> schedules, scopes of work, invoices, change orders, purchase orders, photos, and related documents you upload or generate.</li>
        <li><strong>Usage data:</strong> log data, device and browser information, and the visit statistics described in section 7.</li>
        <li><strong>Communications:</strong> messages you send to support or other users on the platform.</li>
      </ul>

      <h2>2. How we use information</h2>
      <ul>
        <li>Provide, maintain, and improve the platform and its features.</li>
        <li>Enforce role-based access between General Contractors, Subcontractors, Crews, and Suppliers.</li>
        <li>Send transactional notifications by email, in-app alert, push notification and text message (invoice approvals, change order routing, RFI updates, Field Report reminders).</li>
        <li>Detect, investigate, and prevent fraud, abuse, or security incidents.</li>
        <li>Comply with legal obligations.</li>
      </ul>

      <h2>3. Multi-party privacy model</h2>
      <p>
        Ontime is designed around a strict privacy hierarchy. By default:
      </p>
      <ul>
        <li>General Contractors cannot see Subcontractor labor margins.</li>
        <li>Subcontractors cannot see supplier pricing when materials are procured by the general contractor.</li>
        <li>Crews see only the work assigned to them and their own time and expenses.</li>
      </ul>
      <p>
        These rules are enforced at the database layer through Row-Level Security policies, not only in the UI.
      </p>

      <h2>4. Sharing information</h2>
      <p>
        We do not sell personal information. We share data only:
      </p>
      <ul>
        <li>With other participants on a project, as required by your role and the project's configuration.</li>
        <li>With service providers that host infrastructure, send email and text messages, or process payments under contract.</li>
        <li>When required by law or to protect rights, safety, and the integrity of the platform.</li>
      </ul>

      <h2>5. Text messages (SMS)</h2>
      <p>
        If you add a mobile number to your profile, Ontime.Build may send you operational text messages about your
        projects, such as a reminder that today's Field Report is due or that a company you work with has requested
        one. We do not send marketing or promotional texts.
      </p>
      <ul>
        <li>
          <strong>No sharing for marketing.</strong> We do not sell, rent, or share mobile phone numbers, text
          messaging consent, or text message opt-in data with third parties or affiliates for marketing or promotional
          purposes. Mobile information is shared only with the service providers that deliver our messages (our text
          message provider, Twilio, and mobile carriers), and only to send the messages described here.
        </li>
        <li>
          <strong>Opting out.</strong> Reply <strong>STOP</strong> to any text to stop receiving them, or turn off
          Text Notifications in Settings &rarr; Notifications. Reply <strong>HELP</strong> for help, or email{' '}
          <a href="mailto:hello@ontime.build">hello@ontime.build</a>.
        </li>
        <li>
          <strong>Frequency and cost.</strong> Message frequency varies with project activity, typically no more than
          a few messages per day. Message and data rates may apply.
        </li>
        <li>
          <strong>What we keep.</strong> We keep a record of each text sent (the number, the time, the type of alert
          and whether it was accepted for delivery) to prevent duplicates and to honor opt-outs.
        </li>
      </ul>

      <h2>6. Data retention</h2>
      <p>
        Project records (invoices, change orders, contracts, exports) are retained while your organization remains active and for a reasonable period afterward to satisfy legal, accounting, and audit requirements. You may request deletion of personal account data subject to those obligations.
      </p>

      <h2>7. Cookies, analytics and other tools</h2>
      <p>
        <strong>Visit statistics.</strong> Our public site uses Lovable's visitor analytics. It uses no cookies,
        stores nothing on your device, doesn't keep IP addresses and doesn't identify visitors. It records the pages
        visited, where visitors came from, their country, browser, operating system and device type, how long they
        stay, how fast pages load, errors, and which buttons and links are clicked. Detailed data is kept for 90 days
        and daily summaries for a year. Lovable collects this data for us.{' '}
        <a href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer">Lovable's privacy policy</a>{' '}
        explains how it handles it.
      </p>
      <p>
        We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control
        signal. We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors.
        This uses no cookies and doesn't identify you.
      </p>
      <p>
        <strong>Hosting.</strong> Our hosting provider sets one strictly necessary cookie. It makes sure every page
        you load comes from the same version of the site. It holds no information about you and expires within 7 days.
      </p>
      <p>
        <strong>Signing in.</strong> When you sign in, your session is saved in your browser's storage so you stay
        signed in, along with a few preferences such as collapsed panels. If you sign in with Google, Google receives
        the sign-in request.
      </p>
      <p>
        <strong>Other providers.</strong> Fonts are loaded from Google Fonts, which receives your browser's request.
        If you allow push notifications, your browser's push service delivers them. Email is delivered by our email
        providers and text messages by Twilio. Features that summarise or sort your entries send that content to AI
        providers to produce the result.
      </p>

      <h2>8. Your choices</h2>
      <ul>
        <li>Access, update, or correct your profile from account settings.</li>
        <li>Delete your account and personal data at any time from Settings &rarr; Danger Zone &rarr; Delete Account.</li>
        <li>Request an export of your personal data by contacting us.</li>
        <li>Unsubscribe from non-essential email notifications via your notification preferences.</li>
      </ul>

      <h2>8a. Delete your account</h2>
      <p>
        You can permanently delete your account from inside the app: open <strong>Settings</strong>, scroll to the{' '}
        <strong>Danger Zone</strong>, and choose <strong>Delete Account</strong>. After you confirm, deletion is
        immediate and irreversible — there is no grace period.
      </p>
      <p>
        Deleted permanently: your sign-in credentials, profile (name, email, phone), settings and notification
        preferences, notification history, push subscriptions, reminders, memberships and permissions, and the field
        captures, photos, and files you uploaded. If you were the only member of your organization and it had no
        projects, the organization is removed too.
      </p>
      <p>
        Retained but anonymised: shared business records such as invoices, purchase orders, change orders, contracts,
        and audit logs must remain intact for the other companies party to those records and for accounting and audit
        obligations. Your account link and personal identifiers are removed from them, so those records can no longer be
        traced back to you.
      </p>
      <p>
        If you are the last remaining admin of an organization that still has other members or projects, you must
        transfer admin ownership on the Team page before deleting your account, so your company's data is not orphaned.
      </p>

      <h2>9. Security</h2>
      <p>
        We use encryption in transit, private storage buckets with signed URLs, and database-level access controls. See our <a href="/security">Security</a> page for details.
      </p>

      <h2>10. Children</h2>
      <p>
        Ontime is a business product and is not directed to children under 16. We do not knowingly collect personal information from children.
      </p>

      <h2>11. Changes</h2>
      <p>
        We may update this policy from time to time. Material changes will be communicated by email or in-product notice.
      </p>

      <h2>12. Contact</h2>
      <p>
        Questions about this policy? Email <a href="mailto:hello@ontime.build">hello@ontime.build</a>.
      </p>
    </LegalLayout>
  );
}
