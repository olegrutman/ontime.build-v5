/** Choices and wording shared by the website's Profile and Settings pages and the phone's account screens. */
export const TIMEZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu"];

export const timezoneLabel = (zone: string) => zone.replace("America/", "").replace("Pacific/", "").replace(/_/g, " ");

export const CONTACT_METHODS = [
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "text", label: "Text Message" },
];

export type NotificationKey =
  | "notify_email" | "notify_sms" | "notify_push" | "notify_wo_submitted" | "notify_wo_input_requested" | "notify_wo_assigned" | "notify_wo_approved" | "notify_wo_rejected"
  | "notify_inv_submitted" | "notify_inv_approved" | "notify_inv_rejected" | "notify_inv_paid" | "notify_po" | "notify_field_report_reminder" | "notify_estimate"
  | "notify_project_invite" | "notify_join_request";

/** The Settings page's notification switches, in the order and words shown there. Every switch is on until the person turns it off. */
export const NOTIFICATION_GROUPS: { title: string; items: { key: NotificationKey; label: string; detail?: string }[] }[] = [
  {
    title: "Change Orders",
    items: [
      { key: "notify_wo_submitted", label: "Submitted for my approval" },
      { key: "notify_wo_input_requested", label: "Input requested from my company" },
      { key: "notify_wo_assigned", label: "Pricing submitted by my crew" },
      { key: "notify_wo_approved", label: "Approved" },
      { key: "notify_wo_rejected", label: "Rejected" },
    ],
  },
  {
    title: "Invoices",
    items: [
      { key: "notify_inv_submitted", label: "Submitted for approval" },
      { key: "notify_inv_approved", label: "Approved" },
      { key: "notify_inv_rejected", label: "Rejected" },
      { key: "notify_inv_paid", label: "Payments and payment reminders" },
    ],
  },
  { title: "Purchase Orders", items: [{ key: "notify_po", label: "Sent, approved, and released", detail: "Includes orders you receive as a supplier" }] },
  { title: "Field Reports", items: [{ key: "notify_field_report_reminder", label: "End-of-day reminder when today's report is missing or still a draft" }] },
  { title: "Estimates", items: [{ key: "notify_estimate", label: "Submitted and approved" }] },
  {
    title: "Invitations & Access",
    items: [
      { key: "notify_project_invite", label: "Project invitations" },
      { key: "notify_join_request", label: "Requests to join my company" },
    ],
  },
];

export const NOTIFICATION_KEYS: NotificationKey[] = ["notify_email", "notify_sms", "notify_push", ...NOTIFICATION_GROUPS.flatMap((group) => group.items.map((item) => item.key))];

/** What deleting an account removes, as the confirmation lists it. */
export const DELETE_ACCOUNT_REMOVED = [
  "Your sign-in and profile (name, email, phone)",
  "Your settings, notification preferences and notification history",
  "Your project and company memberships and permissions",
  "Your field captures, photos and uploaded files",
  "Reminders and invitations you sent or received",
];

export const DELETE_ACCOUNT_KEPT =
  "Shared business records — invoices, purchase orders, change orders and contracts — must stay intact for the other companies on those jobs. Your name and account link are stripped from them so they can no longer be traced back to you.";

export const DELETE_ACCOUNT_ERRORS: Record<string, string> = {
  sole_admin: "You are the only admin of a company that still has other members or projects. Transfer admin ownership on the Team page first, then delete your account.",
  platform_account: "Internal platform accounts cannot be deleted from the app. Contact support@ontime.build.",
  not_authenticated: "Your session expired. Sign in again and retry.",
};

export const DELETE_ACCOUNT_FAILED = "We could not delete your account right now. Please try again or contact support@ontime.build.";
