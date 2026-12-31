import type { GetAccountOutput, UpdateMyCompanyInput, UpdateCompanyPricingInput, UpdateMyProfileInput } from "./api.gen";

type Account = GetAccountOutput;

export type ProfileDraft = { firstName: string; lastName: string; phone: string; contact: string; timezone: string; jobTitle: string | null; hourlyRate: string };
export type CompanyDraft = Omit<UpdateMyCompanyInput, "insuranceExpires"> & { insuranceExpires: string | null };
export type PricingDraft = { hourlyRate: string; markupPercent: string; minimumCharge: string; crewSize: string; workdayHours: string };

const shown = (value: number | null) => (value === null ? "" : String(value));

/** A typed figure as a number: "$1,250.50" is 1250.5, nothing typed is null, anything else is NaN. */
export function typedNumber(text: string): number | null {
  const clean = text.replace(/[$,%\s]/g, "");
  if (!clean) return null;
  return /^\d*\.?\d+$/.test(clean) ? Number(clean) : Number.NaN;
}

export function profileDraft(account: Account): ProfileDraft {
  const { firstName, lastName, phone, contact, timezone, jobTitle, hourlyRate } = account.profile;
  return { firstName, lastName, phone, contact, timezone, jobTitle, hourlyRate: shown(hourlyRate) };
}

/** What to send, or the reason it can't be sent. */
export function profileInput(draft: ProfileDraft): UpdateMyProfileInput | string {
  const rate = typedNumber(draft.hourlyRate);
  if (rate !== null && !(rate > 0)) return "Enter your hourly rate as a number above zero, or leave it empty.";
  return { ...draft, hourlyRate: rate };
}

export function companyDraft(company: NonNullable<Account["company"]>): CompanyDraft {
  const { name, street, city, state, zip, phone, trade, tradeCustom, licenseNumber, insuranceExpires } = company;
  return { name, street, city, state, zip, phone, trade, tradeCustom, licenseNumber, insuranceExpires };
}

export function companyProblem(draft: CompanyDraft, needsTrade: boolean): string | null {
  if (!draft.name.trim()) return "Enter your company's name.";
  if (needsTrade && !draft.trade) return "Choose your trade.";
  if (draft.trade === "Other" && !draft.tradeCustom.trim()) return "Name your trade.";
  return null;
}

export function pricingDraft(pricing: NonNullable<Account["pricing"]>): PricingDraft {
  return { hourlyRate: shown(pricing.hourlyRate), markupPercent: shown(pricing.markupPercent), minimumCharge: shown(pricing.minimumCharge), crewSize: shown(pricing.crewSize), workdayHours: shown(pricing.workdayHours) };
}

/** What to send, or the reason it can't be sent; the limits are the website's. */
export function pricingInput(draft: PricingDraft): UpdateCompanyPricingInput | string {
  const hourlyRate = typedNumber(draft.hourlyRate);
  const markupPercent = typedNumber(draft.markupPercent);
  const minimumCharge = typedNumber(draft.minimumCharge);
  const crewSize = typedNumber(draft.crewSize);
  const workdayHours = typedNumber(draft.workdayHours);
  if ([hourlyRate, markupPercent, minimumCharge, crewSize, workdayHours].some((value) => Number.isNaN(value))) return "Use numbers only in these fields.";
  if (markupPercent !== null && markupPercent > 100) return "Labor markup can't be more than 100%.";
  if (crewSize !== null && (!Number.isInteger(crewSize) || crewSize < 1)) return "Crew size is a whole number of people, 1 or more.";
  if (workdayHours !== null && (workdayHours < 1 || workdayHours > 24)) return "Work day hours are between 1 and 24.";
  return { hourlyRate, markupPercent, minimumCharge, crewSize, workdayHours };
}

/** Why the password can't be changed yet. */
export function passwordProblem(current: string, next: string, confirm: string): string | null {
  if (!current) return "Enter your current password.";
  if (next.length < 8) return "The new password needs at least 8 characters.";
  if (next !== confirm) return "The new passwords do not match.";
  if (next === current) return "Choose a password different from your current one.";
  return null;
}

/** The account is deleted only after the person types DELETE, as on the website. */
export function deleteConfirmed(text: string): boolean {
  return text.trim() === "DELETE";
}

/** Initials for a company with no logo. */
export function companyInitials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
}
