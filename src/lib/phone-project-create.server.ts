import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { ORG_TYPE_LABELS, type OrgType } from "@/types/organization";
import { SIDING_MATERIALS, TRADES, US_STATES, type TeamMember, type TeamRole, type Trade } from "@/types/projectWizard";

import { apiError } from "./api-route";
import type { CompanySearch, ProjectCreateView, ProjectDraftInput, ProjectViewInput } from "./api-schemas/project-create";
import { withEquipmentSOVLine } from "./equipmentSOV";
import { OTHER_PROJECT_GROUPS } from "./otherProjectTypes";
import { myCompany } from "./phone-company.server";
import { createProjectWith } from "./projectCreateData";
import {
  canCreateProject,
  creatorRoleLabel,
  downstreamRolesFor,
  invitableRolesFor,
  projectCreateSteps,
  projectStepProblem,
  roleRequiresTrade,
  upstreamRolesFor,
  type ProjectDraft,
} from "./projectCreateRules";
import {
  BUILDING_SCOPE_HINT,
  BUILDING_SCOPE_LABEL,
  BUILDING_TYPES,
  ENVELOPE_LAYER_LABEL,
  EXTERIOR_WALL_LABEL,
  GROUND_FLOOR_LABEL,
  INTERIOR_PARTITION_LABEL,
  ROOF_STRUCTURE_LABEL,
  SOV_PHASE_LABELS,
  SOV_PHASE_ORDER,
  UPPER_FLOOR_LABEL,
  WIZARD_FIELD_KEYS,
  generateContractSOVLines,
  generateSOVLines,
  getVisibleQuestions,
  presetForBuildingScope,
  resolveScopeBoundaries,
  storyCountOf,
  validateSOV,
  type Answers,
  type BuildingType,
  type ScopeBoundaries,
  type SOVLine,
  type SOVPhase,
} from "./setupWizardRules";

type Db = SupabaseClient<Database>;
type DraftInput = z.infer<typeof ProjectDraftInput>;
type View = z.input<typeof ProjectCreateView>;

const CONTRACT_KEYS = ["contract_value", "fc_contract_value", "gc_tc_contract_value", "material_responsibility", "equipment_responsibility", "equipment_budget"];
const ANSWER_KEYS = new Set([...WIZARD_FIELD_KEYS, ...CONTRACT_KEYS]);
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const dollars = (value: unknown) => (typeof value === "number" && value > 0 ? money.format(value) : "—");

const SCOPE_STEPS: { key: string; label: string; phases: SOVPhase[] }[] = [
  { key: "structure", label: "Structure", phases: ["mobilization_steel", "per_floor"] },
  { key: "roof", label: "Roof", phases: ["roof"] },
  { key: "envelope", label: "Envelope", phases: ["envelope"] },
  { key: "backout", label: "Backout", phases: ["backout"] },
  { key: "exterior", label: "Exterior", phases: ["exterior_finish"] },
];

/** The phone's draft in the shape the website's wizard keeps, with only answers the setup questions know. */
function websiteDraft(input: DraftInput): ProjectDraft {
  const answers: Answers = {};
  for (const [key, value] of Object.entries(input.answers)) if (ANSWER_KEYS.has(key) && value !== null) answers[key] = value;
  if (input.scopeBoundaries) answers["scope_boundaries"] = input.scopeBoundaries;
  const { building } = input;
  return {
    basics: { name: input.basics.name, projectType: "", address: input.basics.address, city: input.basics.city, state: input.basics.state, zip: input.basics.zip, startDate: input.basics.startDate ?? undefined },
    team: input.team.map(
      (member): TeamMember => ({
        id: member.key,
        companyName: member.companyName,
        contactName: member.contactName,
        contactEmail: member.contactEmail,
        role: member.role,
        trade: roleRequiresTrade(member.role) && member.trade ? (member.trade as Trade) : undefined,
        tradeCustom: member.trade === "Other" && member.tradeCustom ? member.tradeCustom : undefined,
        orgId: member.orgId ?? undefined,
      }),
    ),
    selfPerform: input.selfPerform,
    contractMode: input.mode,
    tmScope: {
      materialResponsibility: building.materialResponsibility,
      buildingType: building.buildingType,
      stories: building.stories,
      foundationType: building.foundationType,
      basementType: building.foundationType === "Basement" ? (building.basementType ?? "Standard") : undefined,
      basementFinish: building.foundationType === "Basement" ? (building.basementFinish ?? "Unfinished") : undefined,
      garageType: building.garageType,
      sidingIncluded: building.sidingIncluded,
      sidingMaterials: building.sidingIncluded ? building.sidingMaterials : [],
      totalSqft: building.totalSqft ?? undefined,
    },
    buildingType: input.buildingType,
    otherProjectLabel: input.buildingType ? input.otherLabel : null,
    answers,
  };
}

/** One tap applied the way the website's wizard applies it. */
function applyChange(draft: ProjectDraft, change: z.infer<typeof ProjectViewInput>["change"]): ProjectDraft {
  if (!change) return draft;
  if (change.type === "building") {
    // Choosing what is being built clears the scope answers and keeps the contract ones. "Other" kinds use custom-home rules.
    const kept: Answers = {};
    for (const key of CONTRACT_KEYS) if (draft.answers[key] !== undefined) kept[key] = draft.answers[key];
    const slug = change.other ? "custom_home" : change.slug;
    return { ...draft, buildingType: slug, otherProjectLabel: slug ? change.other : null, answers: kept };
  }
  const now = resolveScopeBoundaries(draft.answers);
  const stories = storyCountOf(draft.answers);
  const { key, value } = change;
  let next: ScopeBoundaries = now;
  const pick = <T extends string>(labels: Record<T, string>): T => {
    if (typeof value !== "string" || !(value in labels)) throw apiError(409, "That choice isn't available.");
    return value as T;
  };
  if (key === "building_scope") {
    const scope = pick(BUILDING_SCOPE_LABEL);
    next = { ...now, building_scope: scope, ...presetForBuildingScope(scope) };
  } else if (key === "exterior_walls") next = { ...now, exterior_walls: pick(EXTERIOR_WALL_LABEL) };
  else if (key === "ground_floor") next = { ...now, ground_floor: pick(GROUND_FLOOR_LABEL) };
  else if (key === "upper_floors") next = { ...now, upper_floors: pick(UPPER_FLOOR_LABEL) };
  else if (key === "interior_partitions") next = { ...now, interior_partitions: pick(INTERIOR_PARTITION_LABEL) };
  else if (key === "roof_structure") next = { ...now, roof_structure: pick(ROOF_STRUCTURE_LABEL) };
  else if (key === "envelope_layers") {
    const layer = pick(ENVELOPE_LAYER_LABEL);
    next = { ...now, envelope_layers: now.envelope_layers.includes(layer) ? now.envelope_layers.filter((item) => item !== layer) : [...now.envelope_layers, layer] };
  } else if (key === "framed_floors") {
    const floor = Number(value);
    if (!Number.isInteger(floor) || floor < 1 || floor > stories) throw apiError(409, "That floor isn't part of this building.");
    const current = now.framed_floors ?? Array.from({ length: stories }, (_, index) => index + 1);
    const floors = current.includes(floor) ? current.filter((item) => item !== floor) : [...current, floor].sort((a, b) => a - b);
    next = { ...now, framed_floors: floors.length === stories ? null : floors };
  } else if (key === "stair_framing" || key === "roof_covering" || key === "mep_backout") {
    next = { ...now, [key]: value === true || value === "yes" };
  } else throw apiError(409, "That choice isn't available.");
  return { ...draft, answers: { ...draft.answers, scope_boundaries: next } };
}

function schedule(title: string, lines: SOVLine[], buildingType: BuildingType, nonStandard: boolean): View["scope"] extends infer S ? (S extends { schedules: (infer T)[] } ? T : never) : never {
  const active = lines.filter((line) => !line.byOthers);
  const total = active.reduce((sum, line) => sum + line.amount, 0);
  const percent = active.reduce((sum, line) => sum + line.suggested_pct, 0);
  return {
    title,
    summary: `${active.length} line item${active.length === 1 ? "" : "s"} · ${total > 0 ? money.format(total) : "enter contract value"} · ${percent.toFixed(1)}%`,
    warnings: validateSOV(active, total, buildingType, nonStandard).map((warning) => ({ message: warning.message, hard: warning.severity === "hard" })),
    groups: [
      ...SOV_PHASE_ORDER.map((phase) => ({ title: SOV_PHASE_LABELS[phase], lines: active.filter((line) => line.phase === phase && line.line_category !== "equipment") })),
      { title: "Equipment", lines: active.filter((line) => line.line_category === "equipment") },
    ]
      .filter((group) => group.lines.length > 0)
      .map((group) => ({ title: group.title, lines: group.lines.map((line) => ({ description: line.description, percent: `${line.suggested_pct}%`, amount: line.amount > 0 ? money.format(line.amount) : null })) })),
    byOthers: lines.filter((line) => line.byOthers).map((line) => ({ description: line.description, reason: line.byOthersReason ?? null })),
  };
}

function scopeView(draft: ProjectDraft, orgType: OrgType): NonNullable<View["scope"]> | null {
  const buildingType = draft.buildingType;
  if (!buildingType || draft.contractMode !== "fixed" || orgType === "SUPPLIER") return null;
  const { answers } = draft;
  const sb = resolveScopeBoundaries(answers);
  const stories = storyCountOf(answers);
  const nonStandard = !!draft.otherProjectLabel;
  const one = <T extends string>(key: string, title: string, subtitle: string | null, labels: Record<T, string>, selected: T, hints?: Record<T, string>) => ({
    key,
    title,
    subtitle,
    many: false,
    options: (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value], hint: hints?.[value] ?? null, selected: value === selected })),
  });
  const yesNo = (key: string, title: string, subtitle: string, value: boolean) => ({
    key,
    title,
    subtitle,
    many: false,
    options: [
      { value: "yes", label: "In my scope", hint: null, selected: value },
      { value: "no", label: "By others", hint: null, selected: !value },
    ],
  });
  const framed = sb.framed_floors ?? Array.from({ length: stories }, (_, index) => index + 1);
  const boundaries = [
    one("building_scope", "Building scope", "Pick the closest match — it pre-fills the questions below", BUILDING_SCOPE_LABEL, sb.building_scope, BUILDING_SCOPE_HINT),
    one("exterior_walls", "Exterior walls", "Who is framing the exterior wall structure?", EXTERIOR_WALL_LABEL, sb.exterior_walls),
    one("ground_floor", "Floors — ground floor", "Slab-on-grade, framed deck, or concrete podium?", GROUND_FLOOR_LABEL, sb.ground_floor),
    ...(stories > 1 ? [one("upper_floors", "Floors — upper floors", "How are floors 2 and above being built?", UPPER_FLOOR_LABEL, sb.upper_floors)] : []),
    ...(sb.building_scope !== "complete" && stories > 1
      ? [
          {
            key: "framed_floors",
            title: "Which floors are you framing?",
            subtitle: "Uncheck any floor that's out of scope (e.g. vertical addition = 2nd floor + roof only)",
            many: true,
            options: Array.from({ length: stories }, (_, index) => ({ value: String(index + 1), label: `Level ${index + 1}`, hint: null, selected: framed.includes(index + 1) })),
          },
        ]
      : []),
    yesNo("stair_framing", "Stair framing", "Wood stair towers and framed landings", sb.stair_framing),
    one("interior_partitions", "Interior partitions", "Are you framing interior walls?", INTERIOR_PARTITION_LABEL, sb.interior_partitions),
    one("roof_structure", "Roof structure", "Roof framing & sheathing scope", ROOF_STRUCTURE_LABEL, sb.roof_structure),
    ...(sb.roof_structure !== "by_others" ? [yesNo("roof_covering", "Roof covering", "Shingles, membrane, metal roofing", sb.roof_covering)] : []),
    ...(sb.exterior_walls !== "self" && sb.exterior_walls !== "na"
      ? [
          {
            key: "envelope_layers",
            title: "Envelope layers",
            subtitle: "Even though the walls are by others, which layers are you installing?",
            many: true,
            options: (Object.keys(ENVELOPE_LAYER_LABEL) as (keyof typeof ENVELOPE_LAYER_LABEL)[]).map((value) => ({ value, label: ENVELOPE_LAYER_LABEL[value], hint: null, selected: sb.envelope_layers.includes(value) })),
          },
        ]
      : []),
    yesNo("mep_backout", "MEP backout & interior blocking", "Coordination with mechanical, electrical, plumbing", sb.mep_backout),
  ];

  const questions = getVisibleQuestions(buildingType, answers).filter((question) => !CONTRACT_KEYS.includes(question.fieldKey));
  const floors = [...(answers["has_basement"] === "yes" ? ["Basement"] : []), ...Array.from({ length: stories }, (_, index) => `L${index + 1}`), "Roof"];
  const answered = (key: string) => answers[key] !== null && answers[key] !== undefined && answers[key] !== "";
  const groups = SCOPE_STEPS.map((step) => {
    const list = questions.filter((question) => step.phases.includes(question.phase));
    return {
      key: step.key,
      label: step.label,
      progress: `${list.filter((question) => answered(question.fieldKey)).length} / ${list.length}`,
      questions: list.map((question) => ({ id: question.id, key: question.fieldKey, label: question.label, input: question.inputType, options: question.options ?? [], floors: question.inputType === "yes_no_floors" ? floors : [], gate: question.tag === "scope_gate" })),
    };
  }).filter((group) => group.questions.length > 0);

  const contractValue = typeof answers["contract_value"] === "number" ? answers["contract_value"] : 0;
  const crewValue = typeof answers["fc_contract_value"] === "number" ? answers["fc_contract_value"] : 0;
  const primary = withEquipmentSOVLine(generateSOVLines(buildingType, answers), {
    fromRole: orgType === "GC" ? "Owner" : orgType === "TC" ? "Subcontractor" : "Crew",
    toRole: orgType === "FC" ? "Subcontractor" : "General Contractor",
    responsibility: answers["equipment_responsibility"],
    contractValue,
    equipmentBudget: answers["equipment_budget"],
  });
  return {
    boundaries,
    groups,
    schedules: [
      schedule(orgType === "TC" ? "General Contractor → Subcontractor SOV" : "SOV Preview", primary, buildingType, nonStandard),
      ...(orgType === "TC" && crewValue > 0 ? [schedule("Subcontractor → Crew SOV", generateContractSOVLines(buildingType, { ...answers, contract_value: crewValue }, "Crew", "Subcontractor"), buildingType, nonStandard)] : []),
    ],
  };
}

function reviewView(draft: ProjectDraft, orgType: OrgType, scope: ReturnType<typeof scopeView>): View["review"] {
  const { basics, tmScope, answers } = draft;
  const supplier = orgType === "SUPPLIER";
  const simple = supplier || draft.contractMode === "tm";
  const row = (label: string, value: string | null | undefined) => (value ? [{ label, value }] : []);
  const material = (code: unknown) => (code === "SPLIT" ? "Split" : code === "GC" ? "General Contractor" : code === "TC" ? "Subcontractor" : code === "FC" ? "Crew" : "");
  const sections: View["review"] = [
    { title: "Project Basics", note: null, rows: [{ label: "Project Name", value: basics.name || "—" }, { label: "Address", value: `${basics.address}, ${basics.city}, ${basics.state} ${basics.zip}` }, ...row("Start Date", basics.startDate)] },
  ];
  if (draft.contractMode === "tm" && !supplier) {
    sections.push({
      title: "Remodel / Time & Material Project",
      note: "No fixed contract value or scope is set. You'll add Work Orders as the project progresses, and the contract total will grow with each approved Work Order.",
      rows: [],
    });
  }
  if (simple) {
    sections.push({
      title: supplier ? "Project Structure" : "Building Info",
      note: null,
      rows: [
        ...(supplier ? [] : [{ label: "Material Responsibility", value: material(tmScope.materialResponsibility) }]),
        { label: "Building Type", value: BUILDING_TYPES.find((type) => type.slug === tmScope.buildingType)?.label || tmScope.buildingType || "—" },
        { label: "Stories", value: String(tmScope.stories) },
        { label: "Foundation", value: tmScope.foundationType || "—" },
        ...(tmScope.foundationType === "Basement" ? [{ label: "Basement", value: `${tmScope.basementType ?? ""}${tmScope.basementFinish ? ` · ${tmScope.basementFinish}` : ""}` }] : []),
        { label: "Garage", value: tmScope.garageType },
        ...(tmScope.sidingIncluded ? [{ label: "Siding", value: tmScope.sidingMaterials.join(", ") || "Included" }] : []),
        ...row("Total Sqft", tmScope.totalSqft ? tmScope.totalSqft.toLocaleString("en-US") : null),
      ],
    });
  } else {
    sections.push({
      title: "Contracts",
      note: null,
      rows: [
        ...row("Materials supplied by", material(answers["material_responsibility"])),
        ...row("Equipment handled by", material(answers["equipment_responsibility"])),
        ...(answers["equipment_responsibility"] ? row("Equipment value in the contract", dollars(answers["equipment_budget"])) : []),
        { label: orgType === "GC" ? "Owner → You" : orgType === "TC" ? "General Contractor → You" : "Contract value", value: dollars(answers["contract_value"]) },
        ...(orgType === "TC" ? [{ label: "You → Crew", value: dollars(answers["fc_contract_value"]) }] : []),
        ...(orgType === "GC" ? [{ label: "You → Subcontractor", value: dollars(answers["gc_tc_contract_value"]) }] : []),
      ],
    });
    sections.push({
      title: "Scope",
      note: null,
      rows: [
        { label: "Building Type", value: draft.otherProjectLabel || BUILDING_TYPES.find((type) => type.slug === draft.buildingType)?.label || "—" },
        ...(scope ? [{ label: "Building scope", value: BUILDING_SCOPE_LABEL[resolveScopeBoundaries(answers).building_scope] }, ...scope.groups.map((group) => ({ label: group.label, value: `${group.progress} answered` })), ...scope.schedules.map((item) => ({ label: item.title, value: item.summary }))] : []),
      ],
    });
  }
  if (supplier) {
    sections.push({
      title: "Contract",
      note: "Contracts are created automatically when you send an estimate to the General Contractor or Subcontractor handling materials. The accepted estimate total becomes the contract value — no need to enter one here.",
      rows: [],
    });
  }
  sections.push({
    title: "Project Team",
    note: draft.team.length === 0 ? (draft.selfPerform ? "You self-perform this work. No one is invited yet." : "No one is invited yet.") : "Invitations are sent when you create the project.",
    rows: draft.team.map((member) => ({ label: member.companyName, value: [member.role, member.trade === "Other" ? member.tradeCustom : member.trade, member.contactEmail].filter(Boolean).join(" · ") })),
  });
  return sections;
}

async function creatorOf(db: Db, userId: string) {
  const company = await myCompany(db, userId);
  if (!company) return null;
  const [org, profile] = await Promise.all([
    db.from("organizations").select("trade").eq("id", company.org.id).maybeSingle(),
    db.from("profiles").select("email, full_name, first_name").eq("user_id", userId).maybeSingle(),
  ]);
  if (org.error) throw org.error;
  if (profile.error) throw profile.error;
  return { userId, org: { id: company.org.id, name: company.org.name, type: company.org.type as OrgType, trade: org.data?.trade ?? null }, profile: profile.data };
}

/** The New Project wizard as the website runs it, for the draft the phone holds. */
export async function projectCreateView(db: Db, userId: string, input: z.infer<typeof ProjectViewInput>): Promise<View> {
  const creator = await creatorOf(db, userId);
  const orgType = creator?.org.type ?? null;
  const draft = applyChange(websiteDraft(input.draft), input.change);
  const blocked = !creator ? "You aren't part of a company yet." : !canCreateProject(orgType) ? `A ${ORG_TYPE_LABELS[creator.org.type] ?? "company of this kind"} is added to projects by the company that hires it, so it can't start one.` : null;
  const scope = creator && !blocked ? scopeView(draft, creator.org.type) : null;
  const upstream = upstreamRolesFor(orgType);
  const downstream = downstreamRolesFor(orgType);
  const zone = (roles: TeamRole[], title: string, missing: string) => (roles.length ? { title, roles, required: true, missing: draft.team.some((member) => roles.includes(member.role)) ? null : missing } : null);
  const downstreamZone = zone(downstream, "Who bills you — required", `Add at least one ${downstream.join(" or ").toLowerCase()}, or turn on self-performing above.`);
  const supplier = orgType === "SUPPLIER";
  return {
    blocked,
    creator: { company: creator?.org.name ?? "", role: creatorRoleLabel(orgType) },
    steps: blocked ? [] : projectCreateSteps(orgType, draft.contractMode).map((step) => ({ ...step, problem: projectStepProblem(step.id, draft, orgType) })),
    team: {
      upstream: zone(upstream, "Who you bill — required", `Add the ${upstream.join(" or ").toLowerCase()} you're working for. If they're not on Ontime yet, invite them by email and we'll send them an invitation.`),
      downstream: downstreamZone ? { ...downstreamZone, missing: draft.selfPerform ? null : downstreamZone.missing } : null,
      selfPerformLabel: downstream.length ? `We self-perform this work — no ${downstream.join(" or ").toLowerCase()} to invite.` : null,
      otherRoles: invitableRolesFor(orgType).filter((role) => !upstream.includes(role) && !downstream.includes(role)),
      trades: [...TRADES],
    },
    choices: {
      states: [...US_STATES],
      modes: [
        { value: "fixed", label: "Fixed Contract", hint: "Pre-defined contract value with a locked scope of work. Best for projects with clear plans and budgets." },
        { value: "tm", label: "Remodel / T&M", hint: "No upfront contract value. Work Orders define scope as the project grows. Best for remodels and time & material jobs." },
      ],
      buildingTypes: BUILDING_TYPES.map((type) => ({ value: type.slug, label: type.label, hint: type.description })),
      otherGroups: OTHER_PROJECT_GROUPS,
      sidingMaterials: [...SIDING_MATERIALS],
      materials: [
        { value: "GC", label: "General contractor supplies materials", hint: null },
        { value: "TC", label: "Subcontractor supplies materials", hint: null },
        { value: "SPLIT", label: "Split responsibility", hint: null },
      ],
      equipment: [
        { value: "GC", label: "General Contractor", hint: null },
        { value: "TC", label: "Subcontractor", hint: null },
        { value: "FC", label: "Crew", hint: null },
      ],
    },
    buildingInfo: {
      title: supplier ? "Project Structure" : "Building Info",
      description: supplier
        ? "Tell us about the building so you can scope materials. You'll send an estimate to the contractor handling materials later — that becomes the contract."
        : "Describe the building so Work Orders have proper context — no SOV is generated for T&M projects.",
      askMaterials: !supplier,
    },
    contracts: supplier
      ? null
      : {
          title: "Primary Contracts",
          description:
            orgType === "TC"
              ? "These become the official upstream (general contractor) and downstream (crew) contracts for this project."
              : orgType === "GC"
                ? "These become the official upstream (Owner) and downstream (Subcontractor) contracts for this project."
                : "This becomes the official contract record for this project.",
          fields: [
            orgType === "GC"
              ? { key: "contract_value", title: "Owner → You (Prime contract)", label: "Owner contract value — your revenue from the property owner", optional: false }
              : orgType === "TC"
                ? { key: "contract_value", title: "General Contractor → You (Upstream)", label: "What is the general contractor paying you?", optional: false }
                : { key: "contract_value", title: "Contract Value", label: "Total contract value", optional: false },
            ...(orgType === "TC" ? [{ key: "fc_contract_value", title: "You → Crew (Downstream)", label: "Crew contract value — what you'll pay your crew", optional: false }] : []),
            ...(orgType === "GC" ? [{ key: "gc_tc_contract_value", title: "You → Subcontractor (Downstream)", label: "Subcontractor contract value — what you'll pay your subcontractor", optional: true }] : []),
          ],
        },
    buildingType: draft.buildingType,
    otherLabel: draft.otherProjectLabel,
    answers: Object.fromEntries(Object.entries(draft.answers).filter(([key]) => key !== "scope_boundaries")),
    scopeBoundaries: resolveScopeBoundaries(draft.answers),
    scope,
    review: creator && !blocked ? reviewView(draft, creator.org.type, scope) : [],
    createLabel: "Create Project",
  };
}

const ROLE_BY_KIND: Record<string, TeamRole> = { GC: "General Contractor", TC: "Subcontractor", FC: "Crew", SUPPLIER: "Supplier" };

/** Companies the caller's company is connected to, as the website's "Search Existing" finds them. */
export async function searchProjectCompanies(db: Db, userId: string, query: string): Promise<z.input<typeof CompanySearch>> {
  if (query.length < 2) return { companies: [] };
  const company = await myCompany(db, userId);
  const allowed = invitableRolesFor((company?.org.type ?? null) as OrgType | null);
  const found = await db.rpc("search_existing_team_targets", { _query: query, _limit: 10 });
  if (found.error) throw found.error;
  return {
    companies: (found.data ?? []).map((row) => {
      const suggested = ROLE_BY_KIND[row.org_type];
      return {
        orgId: row.org_id,
        name: row.org_name,
        kind: ORG_TYPE_LABELS[row.org_type as OrgType] ?? "Company",
        suggestedRole: suggested && allowed.includes(suggested) ? suggested : (allowed[0] ?? null),
        trade: row.org_trade,
        contactName: row.contact_name ?? "",
        contactEmail: row.contact_email ?? "",
        place: row.city_state,
      };
    }),
  };
}

/** The website refuses an email invitation to someone who already has an account: they are added through search. */
export async function inviteEmailProblem(db: Db, email: string): Promise<string | null> {
  const found = await db.from("profiles").select("id").eq("email", email.toLowerCase()).maybeSingle();
  if (found.error) throw found.error;
  return found.data ? "This person already has an Ontime account. Find their company with the search instead." : null;
}

/** Creates the project through the website's own save, after the website's own checks. */
export async function createProjectFromPhone(db: Db, userId: string, input: DraftInput): Promise<{ projectId: string; message: string }> {
  const creator = await creatorOf(db, userId);
  if (!creator) throw apiError(404, "You aren't part of a company yet.");
  const orgType = creator.org.type;
  if (!canCreateProject(orgType)) throw apiError(403, "Your company can't start a project.");
  const draft = websiteDraft(input);
  for (const step of projectCreateSteps(orgType, draft.contractMode)) {
    const problem = projectStepProblem(step.id, draft, orgType);
    if (problem) throw apiError(409, `${step.label}: ${problem}`);
  }
  if (!(US_STATES as readonly string[]).includes(draft.basics.state)) throw apiError(409, "Choose the state from the list.");
  const allowed = invitableRolesFor(orgType);
  const downstream = downstreamRolesFor(orgType);
  const team: TeamMember[] = [];
  for (const member of draft.team) {
    if (!allowed.includes(member.role)) throw apiError(409, `Your company can't add a ${member.role} to a project.`);
    if (draft.selfPerform && downstream.includes(member.role)) continue;
    if (roleRequiresTrade(member.role) && !member.trade) throw apiError(409, `Choose a trade for ${member.companyName}.`);
    if (member.trade && !(TRADES as readonly string[]).includes(member.trade)) throw apiError(409, "Choose a trade from the list.");
    if (member.orgId) {
      // A company on Ontime is read again from the directory: its name, contact and account never come from the phone.
      const found = await db.rpc("search_existing_team_targets", { _query: member.companyName, _limit: 25 });
      if (found.error) throw found.error;
      const row = (found.data ?? []).find((item) => item.org_id === member.orgId);
      if (!row) throw apiError(409, `${member.companyName} is no longer available to add. Remove it and search again.`);
      team.push({ ...member, companyName: row.org_name, contactName: row.contact_name ?? "", contactEmail: row.contact_email ?? "", userId: row.contact_user_id ?? undefined });
    } else {
      if (!member.companyName || !/^\S+@\S+\.\S+$/.test(member.contactEmail)) throw apiError(409, "An invitation by email needs a company name and an email address.");
      const problem = await inviteEmailProblem(db, member.contactEmail);
      if (problem) throw apiError(409, problem);
      team.push(member);
    }
  }
  const created = await createProjectWith(db, creator, { ...draft, team });
  const simple = orgType === "SUPPLIER" || draft.contractMode === "tm";
  return {
    projectId: created.projectId,
    message: !created.buildingInfoSaved
      ? "Project created. Building info could not be saved; you can update it later."
      : draft.contractMode === "tm" && orgType !== "SUPPLIER"
        ? "Your T&M project is ready. Add Work Orders to get started."
        : simple
          ? "Project created."
          : "Project created. Invitations will be sent to team members.",
  };
}
