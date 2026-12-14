ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'CO_WORK_CHECKIN';
ALTER TABLE public.change_orders ADD COLUMN IF NOT EXISTS work_reminder_sent_at timestamptz;
COMMENT ON COLUMN public.change_orders.work_reminder_sent_at IS 'Fixed-price orders: last time the "Is this work finished?" alert was sent.';