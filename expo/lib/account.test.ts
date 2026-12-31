import { describe, expect, test } from "bun:test";

import { companyProblem, deleteConfirmed, passwordProblem, pricingInput, profileInput, typedNumber } from "./account";

const profile = { firstName: "Oleg", lastName: "R", phone: "", contact: "email", timezone: "America/Denver", jobTitle: null, hourlyRate: "" };
const company = { name: "IMIS", street: "", city: "", state: "", zip: "", phone: "", trade: "Framer", tradeCustom: "", licenseNumber: "", insuranceExpires: null };
const pricing = { hourlyRate: "65", markupPercent: "15", minimumCharge: "", crewSize: "3", workdayHours: "8" };

describe("profile and settings", () => {
  test("figures are read the way people type them", () => {
    expect(typedNumber("$1,250.50")).toBe(1250.5);
    expect(typedNumber("  ")).toBeNull();
    expect(Number.isNaN(typedNumber("abc") as number)).toBe(true);
  });
  test("an empty hourly rate is left alone; a typed one must be above zero", () => {
    expect(profileInput(profile)).toMatchObject({ hourlyRate: null });
    expect(profileInput({ ...profile, hourlyRate: "72.5" })).toMatchObject({ hourlyRate: 72.5 });
    expect(typeof profileInput({ ...profile, hourlyRate: "0" })).toBe("string");
  });
  test("a company needs a name, a trade where trades apply, and a name for Other", () => {
    expect(companyProblem(company, true)).toBeNull();
    expect(companyProblem({ ...company, name: " " }, true)).toBe("Enter your company's name.");
    expect(companyProblem({ ...company, trade: null }, true)).toBe("Choose your trade.");
    expect(companyProblem({ ...company, trade: null }, false)).toBeNull();
    expect(companyProblem({ ...company, trade: "Other" }, true)).toBe("Name your trade.");
  });
  test("pricing defaults keep the website's limits", () => {
    expect(pricingInput(pricing)).toEqual({ hourlyRate: 65, markupPercent: 15, minimumCharge: null, crewSize: 3, workdayHours: 8 });
    expect(pricingInput({ ...pricing, markupPercent: "120" })).toBe("Labor markup can't be more than 100%.");
    expect(pricingInput({ ...pricing, crewSize: "2.5" })).toBe("Crew size is a whole number of people, 1 or more.");
    expect(pricingInput({ ...pricing, workdayHours: "30" })).toBe("Work day hours are between 1 and 24.");
    expect(pricingInput({ ...pricing, hourlyRate: "lots" })).toBe("Use numbers only in these fields.");
  });
  test("a new password needs 8 characters, a match and a change", () => {
    expect(passwordProblem("", "abcdefgh", "abcdefgh")).toBe("Enter your current password.");
    expect(passwordProblem("old-pass", "short", "short")).toBe("The new password needs at least 8 characters.");
    expect(passwordProblem("old-pass", "abcdefgh", "abcdefgx")).toBe("The new passwords do not match.");
    expect(passwordProblem("abcdefgh", "abcdefgh", "abcdefgh")).toBe("Choose a password different from your current one.");
    expect(passwordProblem("old-pass", "abcdefgh", "abcdefgh")).toBeNull();
  });
  test("an account is deleted only after typing DELETE", () => {
    expect(deleteConfirmed("delete")).toBe(false);
    expect(deleteConfirmed(" DELETE ")).toBe(true);
    expect(deleteConfirmed("")).toBe(false);
  });
});
