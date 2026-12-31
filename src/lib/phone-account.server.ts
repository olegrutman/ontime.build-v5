import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { TRADES } from "@/types/projectWizard";
import { ORG_TYPE_LABELS, getJobTitlesForOrgType, type OrgType } from "@/types/organization";

import { CONTACT_METHODS, DELETE_ACCOUNT_KEPT, DELETE_ACCOUNT_REMOVED, NOTIFICATION_GROUPS, TIMEZONES, timezoneLabel, type NotificationKey } from "./accountView";
import type { Account } from "./api-schemas/account";
import { formatPhone } from "./formatPhone";
import { myCompany } from "./phone-company.server";

type Db = SupabaseClient<Database>;
type Address = { street?: string; city?: string; state?: string; zip?: string } | null;

const number = (value: unknown): number | null => (value === null || value === undefined || value === "" ? null : Number(value));

/** The website's Profile and Settings pages as one answer. */
export async function loadAccount(db: Db, userId: string, site: string): Promise<z.input<typeof Account>> {
  const company = await myCompany(db, userId);
  const [profile, settings, rate, active, org, pricing] = await Promise.all([
    db.from("profiles").select("email, first_name, last_name, phone, preferred_contact_method, timezone, job_title").eq("user_id", userId).maybeSingle(),
    db.from("user_settings").select("*").eq("user_id", userId).maybeSingle(),
    db.rpc("get_my_hourly_rate"),
    db.rpc("user_has_active_projects", { _user_id: userId }),
    company ? db.from("organizations").select("id, name, type, org_code, address, phone, trade, trade_custom, license_number, insurance_expiration_date, logo_url").eq("id", company.org.id).maybeSingle() : { data: null, error: null },
    company ? db.from("org_settings").select("default_hourly_rate, labor_markup_percent, minimum_service_charge, default_crew_size, default_workday_hours, use_fc_input_as_base").eq("organization_id", company.org.id).maybeSingle() : { data: null, error: null },
  ]);
  for (const read of [profile, settings, org, pricing]) if (read.error) throw read.error;
  const saved = (settings.data ?? {}) as Partial<Record<NotificationKey, boolean | null>>;
  // Every switch is on until the person turns it off.
  const on = (key: NotificationKey) => saved[key] ?? true;
  const phone = profile.data?.phone ?? "";
  const kind = (org.data?.type ?? null) as OrgType | null;
  const address = (org.data?.address ?? null) as Address;

  return {
    profile: {
      firstName: profile.data?.first_name ?? "",
      lastName: profile.data?.last_name ?? "",
      email: profile.data?.email ?? "",
      phone,
      contact: profile.data?.preferred_contact_method ?? "email",
      timezone: profile.data?.timezone ?? "America/Denver",
      jobTitle: profile.data?.job_title ?? null,
      hourlyRate: rate.error ? null : number(rate.data),
      isAdmin: company?.isAdmin ?? false,
    },
    choices: {
      contactMethods: CONTACT_METHODS,
      timezones: TIMEZONES.map((value) => ({ value, label: timezoneLabel(value) })),
      // A title saved before the list changed stays choosable, so saving the form never drops it.
      jobTitles: [...new Set([...getJobTitlesForOrgType(kind), ...(profile.data?.job_title ? [profile.data.job_title] : [])])],
      trades: [...TRADES],
    },
    company: org.data
      ? {
          id: org.data.id,
          name: org.data.name,
          nameLocked: !!active.data,
          kind: kind ? (ORG_TYPE_LABELS[kind] ?? "Company") : "Company",
          code: org.data.org_code ?? "",
          street: address?.street ?? "",
          city: address?.city ?? "",
          state: address?.state ?? "",
          zip: address?.zip ?? "",
          phone: org.data.phone ?? "",
          needsTrade: kind === "TC" || kind === "FC",
          trade: org.data.trade ?? null,
          tradeCustom: org.data.trade_custom ?? "",
          licenseNumber: org.data.license_number ?? "",
          insuranceExpires: org.data.insurance_expiration_date ?? null,
          logoUrl: org.data.logo_url ?? null,
          canEdit: company?.canManage ?? false,
        }
      : null,
    pricing:
      org.data && kind !== "GC"
        ? {
            hourlyRate: number(pricing.data?.default_hourly_rate),
            markupPercent: number(pricing.data?.labor_markup_percent),
            minimumCharge: number(pricing.data?.minimum_service_charge),
            crewSize: number(pricing.data?.default_crew_size),
            workdayHours: pricing.data ? number(pricing.data.default_workday_hours) : 8,
            crewInputBase: kind === "TC" ? (pricing.data?.use_fc_input_as_base ?? false) : null,
          }
        : null,
    notifications: {
      channels: [
        { key: "notify_email", label: "Email notifications", detail: "Master switch — turn this off and no alert emails are sent to you", value: on("notify_email"), locked: false },
        {
          key: "notify_sms",
          label: "Text notifications",
          detail: phone
            ? `Field Report reminders by text to ${formatPhone(phone) || phone} after you sign up on the consent page. Message and data rates may apply; reply STOP to stop.`
            : "Add your mobile number in your Profile, then sign up on the consent page.",
          value: on("notify_sms"),
          locked: !phone,
        },
        { key: "notify_push", label: "Push notifications", detail: "Alerts on the lock screen of every phone where you turned them on", value: on("notify_push"), locked: false },
      ],
      groups: NOTIFICATION_GROUPS.map((group) => ({ title: group.title, items: group.items.map((item) => ({ key: item.key, label: item.label, detail: item.detail ?? null, value: on(item.key), locked: false })) })),
    },
    textSignUpUrl: `${site}/sms-consent`,
    deletion: { removed: DELETE_ACCOUNT_REMOVED, kept: DELETE_ACCOUNT_KEPT },
  };
}

/** Base64 image data as bytes, or null when it isn't base64. */
export function imageBytes(image: string): Uint8Array | null {
  try {
    const raw = atob(image.replace(/\s/g, ""));
    const bytes = new Uint8Array(raw.length);
    for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}
