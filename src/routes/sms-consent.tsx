import { createFileRoute } from "@tanstack/react-router";
import SmsConsent from "@/pages/legal/SmsConsent";

export const Route = createFileRoute("/sms-consent")({
  component: SmsConsent,
});
