import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { Field } from "@/components/account-parts";
import { Choice } from "@/components/choice";
import { SearchBox } from "@/components/drawn-list";
import { DateField } from "@/components/native/DateField";
import { Toggle } from "@/components/native/Toggle";
import { Group, OptionCard } from "@/components/order-create-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { checkProjectInviteEmail, searchProjectCompanies } from "@/lib/api.gen";
import { localDay } from "@/lib/invoice-review";
import { decisionFailure } from "@/lib/order-failure";
import {
  type Answer,
  type Company,
  type Draft,
  type Member,
  type MemberForm,
  type Role,
  type View as Wizard,
  answerYes,
  emptyMemberForm,
  formFromCompany,
  memberFromForm,
  memberProblem,
  needsTrade,
  tapYesNo,
  toggleFloor,
  typedAmount,
  withAnswer,
  withSelfPerform,
} from "@/lib/project-create";
import { dayDate, isoDay } from "@/lib/reports";

type Edit = (change: (draft: Draft) => Draft) => void;
type Schedule = NonNullable<Wizard["scope"]>["schedules"][number];

const known = (role: Role | "__unknown__"): role is Role => role !== "__unknown__";

/** A number typed freely: the field keeps what was typed, the draft gets the number. */
function AmountField({ label, value, onChange, placeholder, note, money = false }: { label: string; value: number | null; onChange: (value: number | null) => void; placeholder?: string; note?: string; money?: boolean }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const last = useRef(value);
  // A value set from outside (a cleared answer) replaces what was typed; the person's own typing never does.
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(value === null ? "" : String(value));
    }
  }, [value]);
  return (
    <Field
      label={label}
      note={note}
      value={text}
      placeholder={placeholder ?? (money ? "0.00" : "0")}
      keyboardType="decimal-pad"
      maxLength={14}
      onChangeText={(next) => {
        setText(next);
        const amount = typedAmount(next);
        if (amount === undefined) return;
        last.current = amount;
        onChange(amount);
      }}
    />
  );
}

function Wrap({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row flex-wrap gap-stack">
      {children}
    </View>
  );
}

function Creator({ view, line }: { view: Wizard; line: string }) {
  if (!view.creator.company) return null;
  return (
    <View className="mt-item rounded-card bg-card p-inset">
      <Text className="font-body-semibold">{view.creator.company}</Text>
      <Text variant="caption">{[line, view.creator.role].filter(Boolean).join(" · ")}</Text>
    </View>
  );
}

export function BasicsStep({ draft, edit, view }: { draft: Draft; edit: Edit; view: Wizard }) {
  const set = (change: Partial<Draft["basics"]>) => edit((now) => ({ ...now, basics: { ...now.basics, ...change } }));
  const { basics } = draft;
  return (
    <View>
      <Creator view={view} line="Project Owner" />
      <Group title="Project">
        <Field label="Project name" value={basics.name} onChangeText={(name) => set({ name })} placeholder="e.g., Smith Residence" autoCapitalize="words" maxLength={160} />
      </Group>
      <Group title="Location">
        <Field label="Street address" value={basics.address} onChangeText={(address) => set({ address })} placeholder="123 Main Street" textContentType="streetAddressLine1" autoCapitalize="words" maxLength={200} />
        <Field label="City" value={basics.city} onChangeText={(city) => set({ city })} placeholder="City" textContentType="addressCity" autoCapitalize="words" maxLength={100} />
        <View className="flex-row gap-stack">
          <View className="flex-1">
            <Field
              label="State"
              value={basics.state}
              onChangeText={(state) => set({ state: state.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 2) })}
              placeholder="CO"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={2}
              note={basics.state.length === 2 && !view.choices.states.includes(basics.state) ? "Use the two-letter state code." : undefined}
            />
          </View>
          <View className="flex-1">
            <Field label="ZIP" value={basics.zip} onChangeText={(zip) => set({ zip })} placeholder="ZIP" keyboardType="number-pad" textContentType="postalCode" maxLength={20} />
          </View>
        </View>
      </Group>
      <Group title="Start date" note="Optional">
        {basics.startDate ? (
          <View className="gap-stack">
            <DateField label="Start date" value={dayDate(basics.startDate)} onChange={(date) => set({ startDate: isoDay(date) })} />
            <Button variant="ghost" onPress={() => set({ startDate: null })}>
              Remove start date
            </Button>
          </View>
        ) : (
          <Button variant="tinted" onPress={() => set({ startDate: localDay() })}>
            Add a start date
          </Button>
        )}
      </Group>
    </View>
  );
}

function MemberRow({ member, onRemove }: { member: Member; onRemove: () => void }) {
  return (
    <View className="flex-row items-center gap-item rounded-card bg-card p-inset">
      <View className="flex-1 gap-inline">
        <Text className="font-body-semibold">{member.companyName}</Text>
        <Text variant="caption">{[member.contactName, member.contactEmail || "No email"].filter(Boolean).join(" · ")}</Text>
        <Text variant="caption">{[member.role, member.trade === "Other" ? member.tradeCustom : member.trade, member.orgId ? "On Ontime" : "Invite by email"].filter(Boolean).join(" · ")}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${member.companyName}`} onPress={onRemove} className="min-h-[44px] min-w-[44px] items-center justify-center rounded-control active:bg-secondary">
        <Text className="font-body-semibold text-destructive">Remove</Text>
      </Pressable>
    </View>
  );
}

export type Zone = { title: string; roles: Role[] };

export function TeamStep({ draft, edit, view, onAdd }: { draft: Draft; edit: Edit; view: Wizard; onAdd: (zone: Zone) => void }) {
  const { upstream, downstream } = view.team;
  const up = upstream?.roles.filter(known) ?? [];
  const down = downstream?.roles.filter(known) ?? [];
  const others = view.team.otherRoles.filter(known);
  const every = [...new Set([...up, ...down, ...others])];
  const remove = (key: string) => edit((now) => ({ ...now, team: now.team.filter((member) => member.key !== key) }));
  const rows = (roles: Role[]) => draft.team.filter((member) => roles.includes(member.role)).map((member) => <MemberRow key={member.key} member={member} onRemove={() => remove(member.key)} />);
  const rest = draft.team.filter((member) => !up.includes(member.role) && !down.includes(member.role));
  return (
    <View>
      <Creator view={view} line="You — project owner" />
      {upstream ? (
        <Group title={upstream.title} note={up.join(" or ")}>
          {rows(up)}
          {upstream.missing ? <Text className="text-[15px] leading-[20px] text-destructive">{upstream.missing}</Text> : null}
          <Button variant="tinted" onPress={() => onAdd({ title: `Add ${up.join(" or ")}`, roles: up })}>
            {`Add ${up.join(" or ")}`}
          </Button>
        </Group>
      ) : null}
      {downstream ? (
        <Group title={downstream.title} note={down.join(" or ")}>
          {view.team.selfPerformLabel ? <Toggle label={view.team.selfPerformLabel} value={draft.selfPerform} onChange={(on) => edit((now) => withSelfPerform(now, on, down))} /> : null}
          {draft.selfPerform ? null : rows(down)}
          {!draft.selfPerform && downstream.missing ? <Text className="text-[15px] leading-[20px] text-destructive">{downstream.missing}</Text> : null}
          {draft.selfPerform ? null : (
            <Button variant="tinted" onPress={() => onAdd({ title: `Add ${down.join(" or ")}`, roles: down })}>
              {`Add ${down.join(" or ")}`}
            </Button>
          )}
        </Group>
      ) : null}
      {every.length > 0 ? (
        <Group title="Suppliers & others — optional" note="You can also add these later from the project team page.">
          {rest.map((member) => (
            <MemberRow key={member.key} member={member} onRemove={() => remove(member.key)} />
          ))}
          <Button variant="ghost" onPress={() => onAdd({ title: "Add team member", roles: every })}>
            Add team member
          </Button>
        </Group>
      ) : null}
    </View>
  );
}

/** Adding one company: found among the companies you already work with, or invited by email. */
export function AddCompany({ zone, team, trades, onAdd, onCancel }: { zone: Zone; team: Member[]; trades: string[]; onAdd: (member: Member) => void; onCancel: () => void }) {
  const [tab, setTab] = useState<"search" | "invite">("search");
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Company[] | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [form, setForm] = useState<MemberForm | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const turn = useRef(0);
  const text = query.trim();

  useEffect(() => {
    if (tab !== "search" || text.length < 2) {
      setFound(null);
      return;
    }
    const mine = ++turn.current;
    const timer = setTimeout(() => {
      searchProjectCompanies({ query: text })
        .then((result) => {
          if (mine !== turn.current) return;
          setSearchFailed(false);
          setFound(result.companies);
        })
        .catch(() => {
          if (mine !== turn.current) return;
          setSearchFailed(true);
          setFound([]);
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [tab, text]);

  const change = (next: Partial<MemberForm>) => {
    setProblem(null);
    setForm((now) => (now ? { ...now, ...next } : now));
  };
  const add = async () => {
    if (!form || checking) return;
    const wrong = memberProblem(form, team);
    if (wrong) return setProblem(wrong);
    if (!form.orgId) {
      setChecking(true);
      try {
        const check = await checkProjectInviteEmail({ email: form.contactEmail.trim() });
        if (check.problem) {
          setChecking(false);
          return setProblem(check.problem);
        }
      } catch (error) {
        setChecking(false);
        return setProblem(decisionFailure(error, "The email couldn't be checked. Check your connection and try again."));
      }
      setChecking(false);
    }
    onAdd(memberFromForm(form));
  };
  const start = (which: "search" | "invite") => {
    setTab(which);
    setProblem(null);
    setForm(which === "invite" ? emptyMemberForm(zone.roles[0] ?? null) : null);
  };

  return (
    <View>
      <View accessibilityRole="radiogroup" accessibilityLabel="How to add" className="mt-item flex-row gap-stack">
        <Choice label="Search existing" selected={tab === "search"} onPress={() => start("search")} />
        <Choice label="Invite by email" selected={tab === "invite"} onPress={() => start("invite")} />
      </View>
      {tab === "search" && !form ? (
        <View>
          <View className="-mx-margin">
            <SearchBox value={query} onChange={setQuery} placeholder="Company, person or email" label="Search companies" />
          </View>
          <View className="gap-stack pt-item">
            {text.length < 2 ? <Text variant="caption">Type at least two letters to search the companies you already work with.</Text> : null}
            {text.length >= 2 && found === null ? <View accessibilityLabel="Searching" className="h-[56px] rounded-card bg-muted" /> : null}
            {searchFailed ? <Text className="text-destructive">The search didn't work. Check your connection and try again.</Text> : null}
            {found && !searchFailed && found.length === 0 ? <Text variant="caption">No company found. Use Invite by email to send them an invitation.</Text> : null}
            {(found ?? []).map((company) => (
              <Pressable
                key={`${company.orgId}${company.contactEmail}`}
                accessibilityRole="button"
                accessibilityLabel={company.name}
                onPress={() => {
                  setProblem(null);
                  setForm(formFromCompany(company, zone.roles));
                }}
                className="min-h-[56px] justify-center gap-inline rounded-card bg-card px-inset py-item active:bg-secondary"
              >
                <Text className="font-body-semibold">{company.name}</Text>
                <Text variant="caption">{[company.kind, company.trade, company.place, company.contactName || company.contactEmail].filter(Boolean).join(" · ")}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {form ? (
        <View>
          {form.orgId ? (
            <Group title="Company">
              <View className="rounded-card bg-card p-inset">
                <Text className="font-body-semibold">{form.companyName}</Text>
                <Text variant="caption">{[form.contactName, form.contactEmail].filter(Boolean).join(" · ") || "On Ontime"}</Text>
              </View>
              <Button variant="ghost" onPress={() => setForm(null)}>
                Choose a different company
              </Button>
            </Group>
          ) : (
            <Group title="Company">
              <Field label="Company name" value={form.companyName} onChangeText={(companyName) => change({ companyName })} autoCapitalize="words" maxLength={160} />
              <Field label="Contact name" value={form.contactName} onChangeText={(contactName) => change({ contactName })} placeholder="Optional" autoCapitalize="words" maxLength={120} />
              <Field label="Email" value={form.contactEmail} onChangeText={(contactEmail) => change({ contactEmail })} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" maxLength={200} />
            </Group>
          )}
          <Group title="Role on this project">
            <Wrap label="Role on this project">
              {zone.roles.map((role) => (
                <View key={role} className="min-w-[45%] flex-1">
                  <Choice label={role} selected={form.role === role} onPress={() => change({ role })} />
                </View>
              ))}
            </Wrap>
          </Group>
          {form.role && needsTrade(form.role) ? (
            <Group title="Trade">
              <Wrap label="Trade">
                {trades.map((trade) => (
                  <View key={trade} className="min-w-[30%] flex-1">
                    <Choice label={trade} selected={form.trade === trade} onPress={() => change({ trade })} />
                  </View>
                ))}
              </Wrap>
              {form.trade === "Other" ? <Field label="Trade name" value={form.tradeCustom} onChangeText={(tradeCustom) => change({ tradeCustom })} maxLength={80} /> : null}
            </Group>
          ) : null}
          {problem ? (
            <Text accessibilityRole="alert" className="pt-item text-[15px] leading-[20px] text-destructive">
              {problem}
            </Text>
          ) : null}
          <View className="pt-group">
            <Button variant="accent" disabled={checking} onPress={() => void add()}>
              {form.orgId ? "Add to project" : "Add and invite"}
            </Button>
          </View>
        </View>
      ) : null}
      <View className="pt-item">
        <Button variant="ghost" onPress={onCancel}>
          Back to the team
        </Button>
      </View>
    </View>
  );
}

export function ModeStep({ draft, view, onPick }: { draft: Draft; view: Wizard; onPick: (mode: Draft["mode"]) => void }) {
  return (
    <Group title="Structure">
      <View accessibilityRole="radiogroup" accessibilityLabel="Contract mode" className="gap-stack">
        {view.choices.modes.map((mode) => (
          <OptionCard key={mode.value} title={mode.label} detail={mode.hint} selected={draft.mode === mode.value} onPress={() => onPick(mode.value === "tm" ? "tm" : "fixed")} />
        ))}
      </View>
    </Group>
  );
}

const FOUNDATIONS = ["Slab", "Crawl Space", "Basement"] as const;
const BASEMENTS = ["Standard", "Walkout", "Garden Level"] as const;
const FINISHES = ["Finished", "Unfinished", "Partially Finished"] as const;
const GARAGES = ["Attached", "Detached", "None"] as const;

export function BuildingInfoStep({ draft, edit, view }: { draft: Draft; edit: Edit; view: Wizard }) {
  const { building } = draft;
  const set = (change: Partial<Draft["building"]>) => edit((now) => ({ ...now, building: { ...now.building, ...change } }));
  const listed = view.choices.buildingTypes.some((type) => type.value === building.buildingType);
  const other = building.buildingType !== "" && !listed;
  const presets = view.choices.otherGroups.flatMap((group) => group.options);
  return (
    <View>
      {view.buildingInfo.askMaterials ? (
        <Group title="Material responsibility">
          <Wrap label="Material responsibility">
            {(["GC", "TC", "SPLIT"] as const).map((value) => (
              <View key={value} className="min-w-[30%] flex-1">
                <Choice label={value === "SPLIT" ? "Split" : value === "GC" ? "General Contractor" : "Subcontractor"} selected={building.materialResponsibility === value} onPress={() => set({ materialResponsibility: value })} />
              </View>
            ))}
          </Wrap>
        </Group>
      ) : null}
      <Group title="Building type">
        <View accessibilityRole="radiogroup" accessibilityLabel="Building type" className="gap-stack">
          {view.choices.buildingTypes.map((type) => (
            <OptionCard key={type.value} title={type.label} detail={type.hint} selected={building.buildingType === type.value} onPress={() => set({ buildingType: type.value })} />
          ))}
          <OptionCard title="Other" detail="Restaurant, barn, office, school, shed…" selected={other} onPress={() => set({ buildingType: "other" })} />
        </View>
        {other ? (
          <View className="gap-item pt-stack">
            {view.choices.otherGroups.map((group) => (
              <View key={group.label} className="gap-stack">
                <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                  {group.label}
                </Text>
                <Wrap label={group.label}>
                  {group.options.map((option) => (
                    <View key={option} className="min-w-[45%] flex-1">
                      <Choice label={option} selected={building.buildingType === option} onPress={() => set({ buildingType: option })} />
                    </View>
                  ))}
                </Wrap>
              </View>
            ))}
            <Field
              label="Or type a custom project"
              placeholder="e.g., Firehouse, Winery, Boat House…"
              value={building.buildingType !== "other" && !presets.includes(building.buildingType) ? building.buildingType : ""}
              onChangeText={(text) => set({ buildingType: text || "other" })}
              maxLength={80}
            />
          </View>
        ) : null}
      </Group>
      <Group title="Size">
        <AmountField label="Number of stories" value={building.stories} placeholder="1" onChange={(value) => set({ stories: Math.min(99, Math.max(1, Math.round(value ?? 1))) })} />
        <AmountField label="Total sqft (optional)" value={building.totalSqft} placeholder="e.g. 3200" onChange={(value) => set({ totalSqft: value && value >= 1 ? Math.round(value) : null })} />
      </Group>
      <Group title="Foundation type">
        <Wrap label="Foundation type">
          {FOUNDATIONS.map((value) => (
            <View key={value} className="min-w-[30%] flex-1">
              <Choice
                label={value}
                selected={building.foundationType === value}
                onPress={() => set({ foundationType: value, basementType: value === "Basement" ? (building.basementType ?? "Standard") : null, basementFinish: value === "Basement" ? (building.basementFinish ?? "Unfinished") : null })}
              />
            </View>
          ))}
        </Wrap>
        {building.foundationType === "Basement" ? (
          <View className="gap-item pt-stack">
            <Text variant="caption" className="font-body-semibold">
              Basement type
            </Text>
            <Wrap label="Basement type">
              {BASEMENTS.map((value) => (
                <View key={value} className="min-w-[30%] flex-1">
                  <Choice label={value} selected={building.basementType === value} onPress={() => set({ basementType: value })} />
                </View>
              ))}
            </Wrap>
            <Text variant="caption" className="font-body-semibold">
              Finish
            </Text>
            <Wrap label="Basement finish">
              {FINISHES.map((value) => (
                <View key={value} className="min-w-[30%] flex-1">
                  <Choice label={value} selected={building.basementFinish === value} onPress={() => set({ basementFinish: value })} />
                </View>
              ))}
            </Wrap>
          </View>
        ) : null}
      </Group>
      <Group title="Garage">
        <Wrap label="Garage">
          {GARAGES.map((value) => (
            <View key={value} className="min-w-[30%] flex-1">
              <Choice label={value} selected={building.garageType === value} onPress={() => set({ garageType: value })} />
            </View>
          ))}
        </Wrap>
      </Group>
      <Group title="Siding">
        <Toggle label="Siding included" value={building.sidingIncluded} onChange={(on) => set({ sidingIncluded: on, sidingMaterials: on ? building.sidingMaterials : [] })} />
        {building.sidingIncluded ? (
          <View className="gap-stack">
            {view.choices.sidingMaterials.map((material) => (
              <OptionCard
                key={material}
                many
                title={material}
                selected={building.sidingMaterials.includes(material)}
                onPress={() => set({ sidingMaterials: building.sidingMaterials.includes(material) ? building.sidingMaterials.filter((item) => item !== material) : [...building.sidingMaterials, material] })}
              />
            ))}
          </View>
        ) : null}
      </Group>
    </View>
  );
}

export function ContractsStep({ draft, edit, view }: { draft: Draft; edit: Edit; view: Wizard }) {
  const contracts = view.contracts;
  if (!contracts) return null;
  const { answers } = draft;
  const text = (key: string) => (typeof answers[key] === "string" ? (answers[key] as string) : "");
  const amount = (key: string) => (typeof answers[key] === "number" && (answers[key] as number) > 0 ? (answers[key] as number) : null);
  const set = (key: string, value: Answer | null) => edit((now) => withAnswer(now, key, value));
  return (
    <View>
      <Group title="Material responsibility" note="Who is responsible for supplying materials on this project?">
        <View accessibilityRole="radiogroup" accessibilityLabel="Material responsibility" className="gap-stack">
          {view.choices.materials.map((option) => (
            <OptionCard key={option.value} title={option.label} selected={text("material_responsibility") === option.value} onPress={() => set("material_responsibility", option.value)} />
          ))}
        </View>
      </Group>
      <Group title="Equipment responsibility" note="Who is responsible for equipment on this project? Only that company's SOV will include an equipment line.">
        <Wrap label="Equipment responsibility">
          {view.choices.equipment.map((option) => (
            <View key={option.value} className="min-w-[30%] flex-1">
              <Choice label={option.label} selected={text("equipment_responsibility") === option.value} onPress={() => set("equipment_responsibility", option.value)} />
            </View>
          ))}
        </Wrap>
        {text("equipment_responsibility") ? (
          <AmountField money label="Equipment value included in the contract ($)" note="The other SOV lines adjust automatically so the total stays at 100%." value={amount("equipment_budget")} onChange={(value) => set("equipment_budget", value ?? 0)} />
        ) : null}
      </Group>
      {contracts.fields.map((field) => (
        <Group key={field.key} title={field.title} note={field.optional ? "Optional" : null}>
          <AmountField money label={`${field.label} ($)`} value={amount(field.key)} onChange={(value) => set(field.key, value ?? 0)} />
        </Group>
      ))}
    </View>
  );
}

export function BuildingTypeStep({ draft, view, busy, onPick }: { draft: Draft; view: Wizard; busy: boolean; onPick: (slug: string | null, other: string | null) => void }) {
  const [otherOpen, setOtherOpen] = useState(!!draft.otherLabel);
  const [custom, setCustom] = useState("");
  return (
    <View>
      <Group title="Building type" note="This determines which questions you'll answer and how your SOV is structured.">
        <View accessibilityRole="radiogroup" accessibilityLabel="Building type" className="gap-stack">
          {view.choices.buildingTypes.map((type) => (
            <OptionCard
              key={type.value}
              title={type.label}
              detail={type.hint}
              disabled={busy}
              selected={draft.buildingType === type.value && !draft.otherLabel}
              onPress={() => {
                setOtherOpen(false);
                onPick(type.value, null);
              }}
            />
          ))}
          <OptionCard title={draft.otherLabel ?? "Other"} detail="Restaurant, barn, office, school, shed…" disabled={busy} selected={!!draft.otherLabel || otherOpen} onPress={() => setOtherOpen(true)} />
        </View>
      </Group>
      {otherOpen ? (
        <Group title="What kind of project?" note="Pick the closest match — framing scope will use custom-home logic as a base.">
          {view.choices.otherGroups.map((group) => (
            <View key={group.label} className="gap-stack">
              <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
                {group.label}
              </Text>
              <Wrap label={group.label}>
                {group.options.map((option) => (
                  <View key={option} className="min-w-[45%] flex-1">
                    <Choice label={option} disabled={busy} selected={draft.otherLabel === option} onPress={() => onPick(null, option)} />
                  </View>
                ))}
              </Wrap>
            </View>
          ))}
          <Field label="Something else" placeholder="e.g., Firehouse, Winery, Boat House…" value={custom} onChangeText={setCustom} maxLength={80} />
          <Button variant="tinted" disabled={busy || !custom.trim()} onPress={() => onPick(null, custom.trim())}>
            Use this
          </Button>
        </Group>
      ) : null}
    </View>
  );
}

/** The Schedule of Values as it stands: the summary always, the lines on request. */
export function SchedulePreview({ schedule }: { schedule: Schedule }) {
  const [open, setOpen] = useState(false);
  return (
    <View className="gap-stack rounded-card bg-card p-inset">
      <Text variant="caption" className="font-body-semibold uppercase tracking-wide">
        {schedule.title}
      </Text>
      <Text className="font-body-semibold">{schedule.summary}</Text>
      {schedule.warnings.map((warning) => (
        <Text key={warning.message} variant="caption" className={warning.hard ? "text-destructive" : "text-amber-800 dark:text-amber-300"}>
          {warning.message}
        </Text>
      ))}
      <Button variant="ghost" onPress={() => setOpen((now) => !now)}>
        {open ? "Hide the lines" : "Show the lines"}
      </Button>
      {open ? (
        <View className="gap-item">
          {schedule.groups.map((group) => (
            <View key={group.title} className="gap-inline">
              <Text variant="caption" className="font-body-semibold">
                {group.title}
              </Text>
              {group.lines.map((line, index) => (
                <View key={`${line.description}${index}`} className="flex-row gap-stack">
                  <Text className="flex-1 text-[15px] leading-[20px]">{line.description}</Text>
                  <Text className="font-mono text-[14px] leading-[20px] text-muted-foreground">{[line.percent, line.amount].filter(Boolean).join(" · ")}</Text>
                </View>
              ))}
            </View>
          ))}
          {schedule.byOthers.length > 0 ? (
            <View className="gap-inline">
              <Text variant="caption" className="font-body-semibold">{`By others / not in scope (${schedule.byOthers.length})`}</Text>
              {schedule.byOthers.map((line, index) => (
                <Text key={`${line.description}${index}`} variant="caption" className="line-through">
                  {[line.description, line.reason].filter(Boolean).join(" — ")}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function BoundariesStep({ view, busy, onPick }: { view: Wizard; busy: boolean; onPick: (key: string, value: string | boolean | number) => void }) {
  const scope = view.scope;
  if (!scope) return <Text className="pt-group text-muted-foreground">Go back and choose a building type first.</Text>;
  return (
    <View>
      {scope.boundaries.map((section) => (
        <Group key={section.key} title={section.title} note={section.subtitle}>
          <View accessibilityRole={section.many ? undefined : "radiogroup"} accessibilityLabel={section.title} className="gap-stack">
            {section.options.map((option) => (
              <OptionCard
                key={option.value}
                many={section.many}
                title={option.label}
                detail={option.hint}
                selected={option.selected}
                disabled={busy}
                onPress={() => onPick(section.key, section.key === "framed_floors" ? Number(option.value) : option.value)}
              />
            ))}
          </View>
        </Group>
      ))}
      <Group title="Schedule of Values" note="Work someone else is doing is left out, so the schedule reflects only your scope.">
        {scope.schedules.map((schedule) => (
          <SchedulePreview key={schedule.title} schedule={schedule} />
        ))}
      </Group>
    </View>
  );
}

type Question = NonNullable<Wizard["scope"]>["groups"][number]["questions"][number];

function QuestionCard({ question, value, onChange }: { question: Question; value: Answer | null; onChange: (value: Answer | null) => void }) {
  const yes = answerYes(value);
  const detail = typeof value === "object" && value !== null ? value : null;
  const yesNo = question.input !== "number" && question.input !== "dropdown";
  return (
    <View className="gap-stack rounded-card bg-card p-inset">
      <Text className="font-body-semibold">{question.label}</Text>
      {question.gate ? (
        <Text variant="caption" className="font-body-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
          Scope gate
        </Text>
      ) : null}
      {yesNo ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={question.label} className="flex-row gap-stack">
          <Choice label="Yes" selected={yes === true} onPress={() => onChange(tapYesNo(question.input, value, true))} />
          <Choice label="No" selected={yes === false} onPress={() => onChange(tapYesNo(question.input, value, false))} />
        </View>
      ) : null}
      {question.input === "number" ? <AmountField label="Count" value={typeof value === "number" ? value : null} onChange={(next) => onChange(next === null ? null : Math.min(99, next))} /> : null}
      {question.input === "dropdown" ? (
        <Wrap label={question.label}>
          {question.options.map((option) => (
            <View key={option} className="min-w-[45%] flex-1">
              <Choice label={option} selected={value === option} onPress={() => onChange(option)} />
            </View>
          ))}
        </Wrap>
      ) : null}
      {question.input === "yes_no_percent" && yes ? (
        <AmountField label="% of contract" placeholder="3-5" value={typeof detail?.percent === "number" ? detail.percent : null} onChange={(next) => onChange({ enabled: true, percent: next === null ? "" : Math.min(100, next) })} />
      ) : null}
      {question.input === "yes_no_floors" && yes ? (
        <View className="flex-row flex-wrap gap-stack">
          {question.floors.map((floor) => {
            const on = !!detail?.floors?.includes(floor);
            return (
              <Pressable
                key={floor}
                accessibilityRole="checkbox"
                accessibilityLabel={floor}
                accessibilityState={{ checked: on }}
                aria-checked={on}
                onPress={() => onChange(toggleFloor(value, floor))}
                className={on ? "min-h-[44px] min-w-[64px] items-center justify-center rounded-control bg-primary/15 px-4" : "min-h-[44px] min-w-[64px] items-center justify-center rounded-control bg-secondary px-4"}
              >
                <Text className="font-body-semibold">{floor}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {question.input === "yes_no_subtype" && yes && question.options.length > 0 ? (
        <Wrap label={`${question.label} type`}>
          {question.options.map((option) => (
            <View key={option} className="min-w-[45%] flex-1">
              <Choice label={option} selected={detail?.subtype === option} onPress={() => onChange({ enabled: true, subtype: option })} />
            </View>
          ))}
        </Wrap>
      ) : null}
    </View>
  );
}

export function ScopeStep({ draft, edit, view }: { draft: Draft; edit: Edit; view: Wizard }) {
  const scope = view.scope;
  const [open, setOpen] = useState<string | null>(scope?.groups[0]?.key ?? null);
  if (!scope) return <Text className="pt-group text-muted-foreground">Go back and choose a building type first.</Text>;
  return (
    <View>
      <View className="gap-stack pt-group">
        {scope.groups.map((group) => {
          const shown = open === group.key;
          return (
            <View key={group.key} className="gap-stack">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${group.label}, ${group.progress} answered`}
                accessibilityState={{ expanded: shown }}
                onPress={() => setOpen(shown ? null : group.key)}
                className="min-h-[52px] flex-row items-center justify-between rounded-card bg-secondary px-inset active:opacity-80"
              >
                <Text className="font-heading text-[19px] uppercase leading-[24px]">{group.label}</Text>
                <Text className="font-mono text-[14px] text-muted-foreground">{group.progress}</Text>
              </Pressable>
              {shown
                ? group.questions.map((question) => <QuestionCard key={question.id} question={question} value={draft.answers[question.key] ?? null} onChange={(value) => edit((now) => withAnswer(now, question.key, value))} />)
                : null}
            </View>
          );
        })}
      </View>
      <Group title="Schedule of Values" note="Updates as you answer.">
        {scope.schedules.map((schedule) => (
          <SchedulePreview key={schedule.title} schedule={schedule} />
        ))}
      </Group>
    </View>
  );
}

export function ReviewStep({ view }: { view: Wizard }) {
  return (
    <View>
      {view.review.map((section) => (
        <Group key={section.title} title={section.title} note={section.note}>
          {section.rows.length > 0 ? (
            <View className="gap-item rounded-card bg-card p-inset">
              {section.rows.map((row, index) => (
                <View key={`${row.label}${index}`} className="gap-inline">
                  <Text variant="caption">{row.label}</Text>
                  <Text className="font-body-semibold">{row.value}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </Group>
      ))}
    </View>
  );
}
