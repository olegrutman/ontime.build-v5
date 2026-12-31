import { z } from "zod/v4";

const Money = z.number().min(0).max(1_000_000).nullable();
const Switch = z.object({ key: z.string(), label: z.string(), detail: z.string().nullable(), value: z.boolean(), locked: z.boolean() });

export const Account = z.object({
  profile: z.object({
    firstName: z.string(),
    lastName: z.string(),
    email: z.string(),
    phone: z.string(),
    contact: z.string(),
    timezone: z.string(),
    jobTitle: z.string().nullable(),
    hourlyRate: z.number().nullable(),
    isAdmin: z.boolean(),
  }),
  choices: z.object({
    contactMethods: z.array(z.object({ value: z.string(), label: z.string() })),
    timezones: z.array(z.object({ value: z.string(), label: z.string() })),
    jobTitles: z.array(z.string()),
    trades: z.array(z.string()),
  }),
  company: z
    .object({
      id: z.uuid(),
      name: z.string(),
      /** The name can't change while the company is active on projects. */
      nameLocked: z.boolean(),
      kind: z.string(),
      code: z.string(),
      street: z.string(),
      city: z.string(),
      state: z.string(),
      zip: z.string(),
      phone: z.string(),
      needsTrade: z.boolean(),
      trade: z.string().nullable(),
      tradeCustom: z.string(),
      licenseNumber: z.string(),
      insuranceExpires: z.iso.date().nullable(),
      logoUrl: z.string().nullable(),
      canEdit: z.boolean(),
    })
    .nullable(),
  /** Pricing defaults; a General Contractor has none. */
  pricing: z
    .object({ hourlyRate: z.number().nullable(), markupPercent: z.number().nullable(), minimumCharge: z.number().nullable(), crewSize: z.number().nullable(), workdayHours: z.number().nullable(), crewInputBase: z.boolean().nullable() })
    .nullable(),
  notifications: z.object({ channels: z.array(Switch), groups: z.array(z.object({ title: z.string(), items: z.array(Switch) })) }),
  /** The website page where a person signs up for text alerts. */
  textSignUpUrl: z.string(),
  deletion: z.object({ removed: z.array(z.string()), kept: z.string() }),
});

export const UpdateProfileInput = z.object({
  firstName: z.string().trim().max(80),
  lastName: z.string().trim().max(80),
  phone: z.string().trim().max(30),
  contact: z.string().max(20),
  timezone: z.string().max(60),
  jobTitle: z.string().max(80).nullable(),
  hourlyRate: z.number().positive().max(100_000).nullable(),
});

export const UpdateCompanyInput = z.object({
  name: z.string().trim().min(1).max(160),
  street: z.string().trim().max(200),
  city: z.string().trim().max(100),
  state: z.string().trim().max(60),
  zip: z.string().trim().max(20),
  phone: z.string().trim().max(30),
  trade: z.string().max(60).nullable(),
  tradeCustom: z.string().trim().max(80),
  licenseNumber: z.string().trim().max(80),
  insuranceExpires: z.iso.date().nullable(),
});

export const UpdatePricingInput = z.object({
  hourlyRate: Money,
  markupPercent: z.number().min(0).max(100).nullable(),
  minimumCharge: Money,
  crewSize: z.number().int().min(1).max(500).nullable(),
  workdayHours: z.number().min(1).max(24).nullable(),
  crewInputBase: z.boolean().optional(),
});

export const NotificationInput = z.object({ key: z.string().max(60), value: z.boolean() });
// A company logo as base64 JPEG data (no "data:" prefix), or null to remove it. A request stops at 1 MB.
export const LogoInput = z.object({ image: z.string().min(1).max(900_000).nullable() });
export const DeleteAccountResult = z.object({ deleted: z.boolean(), message: z.string().nullable() });
