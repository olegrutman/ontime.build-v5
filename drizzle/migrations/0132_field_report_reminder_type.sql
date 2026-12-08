ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'FIELD_REPORT_REMINDER';

ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS notify_field_report_reminder boolean DEFAULT true;