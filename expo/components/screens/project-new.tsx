import { Stack, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, type ScrollViewInstance, View } from "react-native";

import { AskFirst } from "@/components/ask-first";
import { ActionBar, StepBar, StepIntro } from "@/components/order-create-parts";
import { AddCompany, BasicsStep, BoundariesStep, BuildingInfoStep, BuildingTypeStep, ContractsStep, ModeStep, ReviewStep, ScopeStep, TeamStep, type Zone } from "@/components/project-create-steps";
import { ListSkeleton, LoadFailed } from "@/components/screen-parts";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { type ViewProjectDraftInput, createProject, viewProjectDraft } from "@/lib/api.gen";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { decisionFailure } from "@/lib/order-failure";
import { type Draft, type View as Wizard, draftStarted, emptyDraft, withScope } from "@/lib/project-create";
import { space, useThemeColors } from "@/lib/theme";

const TITLES: Record<string, { title: string; detail: string }> = {
  basics: { title: "Project basics", detail: "Enter the basic information about your project." },
  team: { title: "Project team", detail: "Define both sides of your contract chain so invoices and change orders route correctly." },
  mode: { title: "How is this project structured?", detail: "This determines how contracts, scope, and billing are managed." },
  contracts: { title: "Primary contracts", detail: "" },
  building_type: { title: "What are you building?", detail: "" },
  scope_boundaries: { title: "What are you actually building?", detail: "Start with the overall picture, then fine-tune." },
  scope: { title: "Scope", detail: "Answer questions about your project scope." },
  review: { title: "Review & create", detail: "Review everything before creating your project." },
};

/** The website's New Project wizard: the same steps, rules and save, one step to a screen. */
export function ProjectNewScreen() {
  const router = useRouter();
  const toast = useToast();
  const colors = useThemeColors();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [view, setView] = useState<Wizard | null>(null);
  const [failed, setFailed] = useState<{ message: string; canRetry: boolean } | null>(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [adding, setAdding] = useState<Zone | null>(null);
  const [leaving, setLeaving] = useState(false);
  const turn = useRef(0);
  const current = useRef(draft);
  current.current = draft;
  const scroll = useRef<ScrollViewInstance>(null);

  /** Asks the server what the wizard looks like for this draft; only the newest answer is used. */
  const ask = useCallback(async (next: Draft, change?: ViewProjectDraftInput["change"]): Promise<Wizard | null> => {
    const mine = ++turn.current;
    try {
      const result = await viewProjectDraft({ draft: next, ...(change ? { change } : {}) });
      if (mine !== turn.current) return null;
      setView(result);
      setFailed(null);
      if (change) setDraft((now) => withScope(now, result));
      return result;
    } catch (error) {
      if (mine !== turn.current) return null;
      if (!change) setFailed({ message: error instanceof BackendUnavailableError ? "Creating a project isn't available here right now." : "Couldn't load the project steps. Check your connection.", canRetry: !(error instanceof BackendUnavailableError) });
      else setProblem(decisionFailure(error, "That choice wasn't applied. Check your connection and try again."));
      return null;
    }
  }, []);

  useEffect(() => {
    void ask(current.current);
  }, [ask]);

  const steps = view?.steps ?? [];
  const step = steps[Math.min(index, Math.max(0, steps.length - 1))];
  const stepId = step?.id;
  const last = steps.length > 0 && index >= steps.length - 1;

  // The Schedule of Values follows the answers while the scope questions are open.
  const answers = draft.answers;
  useEffect(() => {
    if (stepId !== "scope") return;
    const timer = setTimeout(() => void ask(current.current), 400);
    return () => clearTimeout(timer);
  }, [answers, stepId, ask]);

  const edit = (change: (now: Draft) => Draft) => {
    setProblem(null);
    setDraft(change);
  };
  const top = () => scroll.current?.scrollTo({ y: 0, animated: false });
  const tap = async (change: NonNullable<ViewProjectDraftInput["change"]>) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    await ask(current.current, change);
    setBusy(false);
  };

  const next = async () => {
    if (busy || !view) return;
    setBusy(true);
    setProblem(null);
    const fresh = await ask(current.current);
    setBusy(false);
    if (!fresh) return setProblem("The step couldn't be checked. Check your connection and try again.");
    const now = fresh.steps[Math.min(index, fresh.steps.length - 1)];
    if (now?.problem) return setProblem(now.problem);
    setIndex(Math.min(index + 1, fresh.steps.length - 1));
    top();
  };
  const back = () => {
    setProblem(null);
    if (adding) return setAdding(null);
    if (index > 0) {
      setIndex(index - 1);
      return top();
    }
    if (draftStarted(draft)) setLeaving(true);
    else router.back();
  };
  const create = async () => {
    if (saving) return;
    setSaving(true);
    setProblem(null);
    try {
      const created = await createProject(current.current);
      success();
      toast.show({ message: created.message, symbol: "checkmark" });
      router.replace({ pathname: "/project/[id]", params: { id: created.projectId } });
    } catch (error) {
      setProblem(decisionFailure(error, "The project wasn't created. Check your connection and try again."));
      setSaving(false);
    }
  };

  const heading = adding ? { title: adding.title, detail: "Find a company you already work with, or invite one by email." } : stepId === "building_info" && view ? { title: view.buildingInfo.title, detail: view.buildingInfo.description } : stepId === "contracts" && view?.contracts ? { title: view.contracts.title, detail: view.contracts.description } : (TITLES[stepId ?? ""] ?? { title: "New project", detail: "" });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Stack.Screen options={{ headerShown: true, title: "New project", headerBackVisible: false, headerShadowVisible: false, headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.primary }} />
      <ScrollView ref={scroll} className="flex-1 bg-background" keyboardShouldPersistTaps="handled" contentContainerStyle={[readable, { paddingTop: space.stack, paddingBottom: space.group, paddingHorizontal: space.margin }]}>
        {!view && !failed ? <ListSkeleton label="Loading the project steps" /> : null}
        {failed && !view ? <LoadFailed message={failed.message} onRetry={failed.canRetry ? () => void ask(current.current) : undefined} /> : null}
        {view?.blocked ? (
          <View className="gap-item pt-group">
            <Text className="font-heading text-[28px] uppercase leading-[32px]">New project</Text>
            <Text className="text-muted-foreground">{view.blocked}</Text>
            <Button variant="tinted" onPress={() => router.back()}>
              Go back
            </Button>
          </View>
        ) : null}
        {view && !view.blocked && step ? (
          <View>
            <View className="gap-item">
              <StepBar step={index + 1} total={steps.length} />
              <StepIntro eyebrow={`Step ${index + 1} of ${steps.length} · ${step.label}`} title={heading.title} {...(heading.detail ? { detail: heading.detail } : {})} />
            </View>
            {adding ? (
              <AddCompany
                zone={adding}
                team={draft.team}
                trades={view.team.trades}
                onCancel={() => setAdding(null)}
                onAdd={(member) => {
                  const added = { ...current.current, team: [...current.current.team, member] };
                  edit(() => added);
                  setAdding(null);
                  void ask(added);
                }}
              />
            ) : stepId === "basics" ? (
              <BasicsStep draft={draft} edit={edit} view={view} />
            ) : stepId === "team" ? (
              <TeamStep
                draft={draft}
                view={view}
                onAdd={setAdding}
                edit={(change) => {
                  const changed = change(current.current);
                  edit(() => changed);
                  void ask(changed);
                }}
              />
            ) : stepId === "mode" ? (
              <ModeStep
                draft={draft}
                view={view}
                onPick={(mode) => {
                  const changed = { ...current.current, mode };
                  edit(() => changed);
                  void ask(changed);
                }}
              />
            ) : stepId === "building_info" ? (
              <BuildingInfoStep draft={draft} edit={edit} view={view} />
            ) : stepId === "contracts" ? (
              <ContractsStep draft={draft} edit={edit} view={view} />
            ) : stepId === "building_type" ? (
              <BuildingTypeStep draft={draft} view={view} busy={busy} onPick={(slug, other) => void tap({ type: "building", slug: slug as Draft["buildingType"], other })} />
            ) : stepId === "scope_boundaries" ? (
              <BoundariesStep view={view} busy={busy} onPick={(key, value) => void tap({ type: "boundary", key, value })} />
            ) : stepId === "scope" ? (
              <ScopeStep draft={draft} edit={edit} view={view} />
            ) : (
              <ReviewStep view={view} />
            )}
            {leaving ? (
              <View className="pt-group">
                <AskFirst question="Cancel project setup? Your progress will be discarded." cancel="Keep working" confirm="Discard and exit" danger onCancel={() => setLeaving(false)} onConfirm={() => router.back()} />
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      {view && !view.blocked && step && !adding ? (
        <ActionBar problem={problem} saving={saving}>
          <Button variant="tinted" className="flex-1" disabled={busy} onPress={back}>
            {index === 0 ? "Cancel" : "Back"}
          </Button>
          {last ? (
            <Button variant="accent" className="flex-1" onPress={() => void create()}>
              {view.createLabel}
            </Button>
          ) : (
            <Button variant="accent" className="flex-1" disabled={busy} onPress={() => void next()}>
              Next
            </Button>
          )}
        </ActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}
