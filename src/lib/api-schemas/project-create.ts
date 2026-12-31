import { z } from "zod/v4";

const Text = (max: number) => z.string().trim().max(max);
const Role = z.enum(["General Contractor", "Subcontractor", "Crew", "Supplier"]);

// One setup answer: yes/no and list choices are words, counts and money are numbers, and "yes, with details" is an object.
const AnswerValue = z.union([
  z.string().max(120),
  z.number(),
  z.boolean(),
  z.null(),
  z.object({ enabled: z.boolean(), percent: z.union([z.number().min(0).max(100), z.literal("")]).optional(), floors: z.array(z.string().max(20)).max(120).optional(), subtype: z.string().max(120).optional() }),
]);

export const ScopeBoundariesInput = z.object({
  building_scope: z.enum(["complete", "shell_only", "interior_only", "addition_vertical", "addition_horizontal", "specific"]),
  exterior_walls: z.enum(["self", "by_others_concrete", "by_others_cmu", "by_others_tilt", "by_others_steel", "na"]),
  interior_partitions: z.enum(["full", "partial", "none"]),
  roof_structure: z.enum(["trusses", "rafters", "steel_joist", "by_others"]),
  roof_covering: z.boolean(),
  envelope_layers: z.array(z.enum(["sheathing", "wrb", "insulation", "siding"])).max(4),
  mep_backout: z.boolean(),
  ground_floor: z.enum(["framed_self", "slab_by_others", "podium_by_others", "na"]),
  upper_floors: z.enum(["framed_self", "ijoist_self", "steel_by_others", "concrete_by_others", "na"]),
  stair_framing: z.boolean(),
  framed_floors: z.array(z.number().int().min(1).max(99)).max(99).nullable(),
});

export const TeamMemberInput = z.object({
  /** The phone's own key for the row. */
  key: z.string().min(1).max(60),
  /** A company already on Ontime, as the search returned it; null for an invitation by email. */
  orgId: z.uuid().nullable(),
  companyName: Text(160),
  contactName: Text(120),
  contactEmail: Text(200),
  role: Role,
  trade: z.string().max(60).nullable(),
  tradeCustom: Text(80),
});

export const ProjectDraftInput = z.object({
  basics: z.object({ name: Text(160), address: Text(200), city: Text(100), state: z.string().max(2), zip: Text(20), startDate: z.iso.date().nullable() }),
  team: z.array(TeamMemberInput).max(30),
  selfPerform: z.boolean(),
  mode: z.enum(["fixed", "tm"]),
  building: z.object({
    materialResponsibility: z.enum(["GC", "TC", "SPLIT"]),
    buildingType: Text(80),
    stories: z.number().int().min(1).max(99),
    foundationType: z.enum(["Slab", "Crawl Space", "Basement", ""]),
    basementType: z.enum(["Walkout", "Garden Level", "Standard"]).nullable(),
    basementFinish: z.enum(["Finished", "Unfinished", "Partially Finished"]).nullable(),
    garageType: z.enum(["Attached", "Detached", "None"]),
    sidingIncluded: z.boolean(),
    sidingMaterials: z.array(z.string().max(40)).max(10),
    totalSqft: z.number().int().min(1).max(10_000_000).nullable(),
  }),
  buildingType: z.enum(["custom_home", "track_home", "townhome", "apartments_mf", "hotel", "senior_living"]).nullable(),
  otherLabel: Text(80).nullable(),
  answers: z.record(z.string().max(60), AnswerValue),
  scopeBoundaries: ScopeBoundariesInput.nullable(),
});

export const ProjectViewInput = z.object({
  draft: ProjectDraftInput,
  /** A tap whose effect the website's own rules work out: choosing what is being built, or one scope-boundary tile. */
  change: z
    .union([
      z.object({ type: z.literal("building"), slug: z.enum(["custom_home", "track_home", "townhome", "apartments_mf", "hotel", "senior_living"]).nullable(), other: Text(80).nullable() }),
      z.object({ type: z.literal("boundary"), key: z.string().max(40), value: z.union([z.string().max(40), z.boolean(), z.number().int()]) }),
    ])
    .optional(),
});

const Option = z.object({ value: z.string(), label: z.string(), hint: z.string().nullable() });
const Zone = z.object({ title: z.string(), roles: z.array(Role), required: z.boolean(), missing: z.string().nullable() });
const Sov = z.object({
  title: z.string(),
  summary: z.string(),
  warnings: z.array(z.object({ message: z.string(), hard: z.boolean() })),
  groups: z.array(z.object({ title: z.string(), lines: z.array(z.object({ description: z.string(), percent: z.string(), amount: z.string().nullable() })) })),
  byOthers: z.array(z.object({ description: z.string(), reason: z.string().nullable() })),
});

export const ProjectCreateView = z.object({
  /** Null when this company can't start a project. */
  blocked: z.string().nullable(),
  creator: z.object({ company: z.string(), role: z.string().nullable() }),
  steps: z.array(z.object({ id: z.string(), label: z.string(), description: z.string(), problem: z.string().nullable() })),
  team: z.object({ upstream: Zone.nullable(), downstream: Zone.nullable(), selfPerformLabel: z.string().nullable(), otherRoles: z.array(Role), trades: z.array(z.string()) }),
  choices: z.object({
    states: z.array(z.string()),
    modes: z.array(Option),
    buildingTypes: z.array(Option),
    otherGroups: z.array(z.object({ label: z.string(), options: z.array(z.string()) })),
    sidingMaterials: z.array(z.string()),
    materials: z.array(Option),
    equipment: z.array(Option),
  }),
  buildingInfo: z.object({ title: z.string(), description: z.string(), askMaterials: z.boolean() }),
  contracts: z.object({ title: z.string(), description: z.string(), fields: z.array(z.object({ key: z.string(), title: z.string(), label: z.string(), optional: z.boolean() })) }).nullable(),
  /** The draft's scope parts as they stand after any change. */
  buildingType: z.string().nullable(),
  otherLabel: z.string().nullable(),
  answers: z.record(z.string(), AnswerValue),
  scopeBoundaries: ScopeBoundariesInput,
  scope: z
    .object({
      boundaries: z.array(z.object({ key: z.string(), title: z.string(), subtitle: z.string().nullable(), many: z.boolean(), options: z.array(z.object({ value: z.string(), label: z.string(), hint: z.string().nullable(), selected: z.boolean() })) })),
      groups: z.array(
        z.object({
          key: z.string(),
          label: z.string(),
          progress: z.string(),
          questions: z.array(z.object({ id: z.string(), key: z.string(), label: z.string(), input: z.enum(["yes_no", "number", "dropdown", "yes_no_percent", "yes_no_floors", "yes_no_subtype"]), options: z.array(z.string()), floors: z.array(z.string()), gate: z.boolean() })),
        }),
      ),
      schedules: z.array(Sov),
    })
    .nullable(),
  review: z.array(z.object({ title: z.string(), note: z.string().nullable(), rows: z.array(z.object({ label: z.string(), value: z.string() })) })),
  createLabel: z.string(),
});

export const CompanySearchInput = z.object({ query: Text(80) });
export const CompanySearch = z.object({
  companies: z.array(z.object({ orgId: z.uuid(), name: z.string(), kind: z.string(), suggestedRole: Role.nullable(), trade: z.string().nullable(), contactName: z.string(), contactEmail: z.string(), place: z.string().nullable() })),
});
export const InviteEmailInput = z.object({ email: z.email().max(200) });
export const InviteEmailCheck = z.object({ problem: z.string().nullable() });
export const ProjectCreated = z.object({ projectId: z.uuid(), message: z.string() });
