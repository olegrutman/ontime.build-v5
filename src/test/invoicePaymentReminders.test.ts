import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const REMINDERS = ['INVOICE_PAYMENT_REMINDER', 'INVOICE_CONFIRM_REMINDER'];
const emailFn = readFileSync('supabase/functions/send-notification-email/index.ts', 'utf8');
const dir = 'drizzle/migrations';
// The newest migration that defines the email trigger decides which alerts are emailed.
const trigger = readdirSync(dir)
  .filter(f => f.endsWith('.sql'))
  .sort()
  .map(f => readFileSync(`${dir}/${f}`, 'utf8'))
  .filter(sql => sql.includes('CREATE TRIGGER trg_send_notification_email'))
  .pop() ?? '';

describe('unpaid invoice reminders', () => {
  it('are emailed, and follow the same personal switch as other payment emails', () => {
    for (const type of REMINDERS) {
      expect(trigger).toContain(`'${type}'::notification_type`);
      expect(emailFn).toContain(`${type}: 'notify_inv_paid'`);
    }
  });

  it('never go out by text message', () => {
    const sms = readFileSync('supabase/functions/_shared/sms.ts', 'utf8');
    for (const type of REMINDERS) expect(sms).not.toContain(type);
  });
});
