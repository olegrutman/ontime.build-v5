import type { CreateProjectInput, SearchProjectCompaniesOutput, ViewProjectDraftOutput } from "./api.gen";

export type Draft = CreateProjectInput;
export type Member = Draft["team"][number];
export type Role = Member["role"];
export type Answer = NonNullable<Draft["answers"][string]>;
export type View = ViewProjectDraftOutput;
export type Company = SearchProjectCompaniesOutput["companies"][number];

export function emptyDraft(): Draft {
  return {
    basics: { name: "", address: "", city: "", state: "", zip: "", startDate: null },
    team: [],
    selfPerform: false,
    mode: "fixed",
    building: { materialResponsibility: "GC", buildingType: "", stories: 1, foundationType: "", basementType: null, basementFinish: null, garageType: "None", sidingIncluded: false, sidingMaterials: [], totalSqft: null },
    buildingType: null,
    otherLabel: null,
    answers: {},
    scopeBoundaries: null,
  };
}

/** The kinds of company that start projects; a Crew is added by the company that hires it. */
export function mayStartProject(kind: string | undefined): boolean {
  return kind === "General Contractor" || kind === "Subcontractor" || kind === "Supplier";
}

/** Whether anything was entered, so leaving asks first. */
export function draftStarted(draft: Draft): boolean {
  const { basics } = draft;
  return !!(basics.name || basics.address || basics.city || basics.zip || draft.team.length);
}

export const needsTrade = (role: Role) => role === "Subcontractor" || role === "Crew";

let made = 0;
/** A key for a new team row; it only has to be unique inside this draft. */
export function memberKey(): string {
  made += 1;
  return `m${Date.now().toString(36)}${made}`;
}

export type MemberForm = { orgId: string | null; companyName: string; contactName: string; contactEmail: string; role: Role | null; trade: string | null; tradeCustom: string };

export const emptyMemberForm = (role: Role | null): MemberForm => ({ orgId: null, companyName: "", contactName: "", contactEmail: "", role, trade: null, tradeCustom: "" });

export function formFromCompany(company: Company, roles: Role[]): MemberForm {
  const suggested = company.suggestedRole && company.suggestedRole !== "__unknown__" && roles.includes(company.suggestedRole) ? company.suggestedRole : (roles[0] ?? null);
  return { orgId: company.orgId, companyName: company.name, contactName: company.contactName, contactEmail: company.contactEmail, role: suggested, trade: company.trade, tradeCustom: "" };
}

/** Why this company can't be added yet. */
export function memberProblem(form: MemberForm, team: Member[]): string | null {
  if (!form.companyName.trim()) return "Enter the company's name.";
  if (!form.orgId && !/^\S+@\S+\.\S+$/.test(form.contactEmail.trim())) return "Enter the email address the invitation goes to.";
  if (!form.role) return "Choose their role on this project.";
  if (needsTrade(form.role) && !form.trade) return "Choose their trade.";
  if (needsTrade(form.role) && form.trade === "Other" && !form.tradeCustom.trim()) return "Name their trade.";
  if (form.orgId && team.some((member) => member.orgId === form.orgId)) return "That company is already on the list.";
  if (!form.orgId && team.some((member) => member.contactEmail.toLowerCase() === form.contactEmail.trim().toLowerCase())) return "That email is already on the list.";
  return null;
}

export function memberFromForm(form: MemberForm): Member {
  const role = form.role as Role;
  const trade = needsTrade(role) ? form.trade : null;
  return { key: memberKey(), orgId: form.orgId, companyName: form.companyName.trim(), contactName: form.contactName.trim(), contactEmail: form.contactEmail.trim(), role, trade, tradeCustom: trade === "Other" ? form.tradeCustom.trim() : "" };
}

/** Turning self-perform on drops the companies that would have billed you, as the website does. */
export function withSelfPerform(draft: Draft, on: boolean, downstream: readonly string[]): Draft {
  return { ...draft, selfPerform: on, team: on ? draft.team.filter((member) => !downstream.includes(member.role)) : draft.team };
}

/** A typed count or amount: nothing typed is null, anything that isn't a number is ignored. */
export function typedAmount(text: string): number | null | undefined {
  const clean = text.replace(/[$,\s]/g, "");
  if (!clean) return null;
  return /^\d*\.?\d+$/.test(clean) ? Number(clean) : undefined;
}

/** Yes, no, or not answered, for every kind of yes-or-no question. */
export function answerYes(value: Answer | null | undefined): boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "object") return value.enabled;
  return value === "yes" ? true : value === "no" ? false : null;
}

/** The answer after tapping Yes or No on a question of this kind. A plain yes/no tapped again clears; the detailed kinds keep their details. */
export function tapYesNo(input: string, current: Answer | null | undefined, yes: boolean): Answer | null {
  if (input === "yes_no") {
    const word = yes ? "yes" : "no";
    return current === word ? null : word;
  }
  if (!yes) return "no";
  const kept = typeof current === "object" && current !== null ? current : null;
  if (input === "yes_no_percent") return { enabled: true, percent: kept?.percent ?? "" };
  if (input === "yes_no_floors") return { enabled: true, floors: kept?.floors ?? [] };
  return { enabled: true, subtype: kept?.subtype ?? "" };
}

export function toggleFloor(current: Answer | null | undefined, floor: string): Answer {
  const floors = typeof current === "object" && current !== null ? (current.floors ?? []) : [];
  return { enabled: true, floors: floors.includes(floor) ? floors.filter((item) => item !== floor) : [...floors, floor] };
}

export function withAnswer(draft: Draft, key: string, value: Answer | null): Draft {
  return { ...draft, answers: { ...draft.answers, [key]: value } };
}

/** The scope parts of the draft as the server worked them out after a tap. */
export function withScope(draft: Draft, view: View): Draft {
  const known = ["custom_home", "track_home", "townhome", "apartments_mf", "hotel", "senior_living"] as const;
  const buildingType = known.find((slug) => slug === view.buildingType) ?? null;
  const { scopeBoundaries } = view;
  const clean = <T extends string>(value: T | "__unknown__", fallback: T): T => (value === "__unknown__" ? fallback : value);
  return {
    ...draft,
    buildingType,
    otherLabel: view.otherLabel,
    answers: view.answers as Draft["answers"],
    scopeBoundaries: {
      ...scopeBoundaries,
      building_scope: clean(scopeBoundaries.building_scope, "complete"),
      exterior_walls: clean(scopeBoundaries.exterior_walls, "self"),
      interior_partitions: clean(scopeBoundaries.interior_partitions, "full"),
      roof_structure: clean(scopeBoundaries.roof_structure, "trusses"),
      ground_floor: clean(scopeBoundaries.ground_floor, "framed_self"),
      upper_floors: clean(scopeBoundaries.upper_floors, "framed_self"),
      envelope_layers: scopeBoundaries.envelope_layers.filter((layer): layer is Exclude<typeof layer, "__unknown__"> => layer !== "__unknown__"),
    },
  };
}
