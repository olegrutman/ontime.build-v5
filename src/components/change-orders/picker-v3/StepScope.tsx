import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Check, ChevronDown, Loader2, Plus, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import {
  isCustomWorkKey, scenarioLineKey, scenariosForSystem, scenarioTagsForSystem,
  type ScenarioSummary,
} from '@/lib/scenarioSystems';
import type { PickerState, PickerAction } from './types';
import { SectionLabel } from './sharedPicker';
import { SYSTEMS, SCOPES } from './catalog';

interface StepScopeProps {
  state: PickerState;
  dispatch: React.Dispatch<PickerAction>;
  projectType?: string | null | undefined;
}

interface ScenarioLine { id: string; scenario_id: string; description: string; default_unit: string | null }

export function StepScope({ state, dispatch, projectType }: StepScopeProps) {
  const cur = state.items[state.currentItemIndex];
  const [openScenario, setOpenScenario] = useState<string | null>(null);
  const [customText, setCustomText] = useState('');

  const sys = cur!.system ? SYSTEMS[cur!.system] : null;
  const scopeOptions = (sys?.scopes ?? []).map((id) => SCOPES[id]).filter(Boolean);
  const tags = useMemo(() => scenarioTagsForSystem(cur!.system), [cur!.system]);

  const { data: library = [], isLoading: scenariosLoading } = useQuery({
    queryKey: ['builder-scenarios', tags],
    enabled: tags.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('co_scenarios')
        .select('id, name, system_tag, project_types, problem_tags')
        .in('system_tag', tags)
        .order('name', { ascending: true });
      if (error) throw error;
      return (data ?? []) as ScenarioSummary[];
    },
  });
  const scenarios = useMemo(() => scenariosForSystem(library, cur!.system, projectType), [library, cur!.system, projectType]);
  const scenarioIds = useMemo(() => scenarios.map(s => s.id), [scenarios]);

  const { data: lines = [], isLoading: linesLoading } = useQuery({
    queryKey: ['builder-scenario-lines', scenarioIds],
    enabled: scenarioIds.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('co_scenario_lines')
        .select('id, scenario_id, description, default_unit')
        .in('scenario_id', scenarioIds)
        .order('line_no', { ascending: true });
      if (error) throw error;
      return (data ?? []) as ScenarioLine[];
    },
  });
  const linesByScenario = useMemo(() => {
    const map = new Map<string, ScenarioLine[]>();
    for (const line of lines) map.set(line.scenario_id, [...(map.get(line.scenario_id) ?? []), line]);
    return map;
  }, [lines]);

  const toggle = (id: string, label: string, scenarioName?: string) =>
    dispatch({ type: 'TOGGLE_WORK_TYPE', workTypeId: id, workTypeName: label, scenarioName });

  const openSituation = (scenario: ScenarioSummary) => {
    const own = linesByScenario.get(scenario.id) ?? [];
    if (openScenario === scenario.id) { setOpenScenario(null); return; }
    setOpenScenario(scenario.id);
    // First open ticks every suggested fix; reopening keeps the user's choices.
    if (!own.some(l => cur!.workTypes.has(scenarioLineKey(l.id)))) {
      dispatch({ type: 'APPLY_SCENARIO', scenarioName: scenario.name, lines: own.map(l => ({ id: scenarioLineKey(l.id), name: l.description })) });
    }
  };

  const addCustom = () => {
    const text = customText.trim();
    if (!text) return;
    toggle(`custom:${Date.now()}`, text);
    setCustomText('');
  };
  const customKeys = [...cur!.workTypes].filter(isCustomWorkKey);

  return (
    <div>
      <div className="mb-3.5">
        <p className="text-[0.6rem] font-bold text-state-open-foreground uppercase tracking-[1.5px] mb-1">
          Step 3 of 6 · Problem &amp; work
        </p>
        <h2 className="font-heading text-[1.6rem] font-black text-foreground leading-tight tracking-tight">
          What happened, and what needs to be done?
        </h2>
        <p className="text-[0.78rem] text-muted-foreground mt-1 max-w-xl leading-relaxed">
          Start from a common situation for{' '}
          <span className="font-semibold text-foreground">{sys?.label ?? 'this part of the building'}</span>, pick
          single items, or write your own. You can mix all three.
        </p>
      </div>

      {!sys ? (
        <div className="flex items-start gap-2.5 p-4 rounded-lg border border-state-open/30 bg-state-open-bg text-state-open-foreground">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <div className="text-[0.8rem]">
            Pick the part of the building first — that decides which situations and items are offered here.
          </div>
        </div>
      ) : (
        <>
          {tags.length > 0 && (
            <>
              <SectionLabel>Common situations</SectionLabel>
              {/* Fixes load with the situations, so opening one can tick them straight away. */}
              {scenariosLoading || linesLoading ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading situations…</p>
              ) : scenarios.length === 0 ? (
                <p className="text-sm text-muted-foreground">No ready-made situations for this part yet. Pick items below.</p>
              ) : (
                <ul className="space-y-2">
                  {scenarios.map((scenario) => {
                    const own = linesByScenario.get(scenario.id) ?? [];
                    const picked = own.filter(l => cur!.workTypes.has(scenarioLineKey(l.id)));
                    const isOpen = openScenario === scenario.id;
                    return (
                      <li key={scenario.id} className={cn('rounded-lg border-[1.5px] bg-background', picked.length > 0 ? 'border-state-open' : 'border-border')}>
                        <Button
                          type="button"
                          variant="ghost"
                          aria-expanded={isOpen}
                          onClick={() => openSituation(scenario)}
                          className="h-auto w-full justify-between gap-3 whitespace-normal rounded-lg px-3 py-2.5 text-left"
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-bold text-foreground">{scenario.name}</span>
                            <span className="block text-xs text-muted-foreground">
                              {picked.length > 0
                                ? `${picked.length} of ${own.length} fixes selected`
                                : `${own.length} suggested fix${own.length === 1 ? '' : 'es'}`}
                            </span>
                          </span>
                          <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
                        </Button>
                        {isOpen && (
                          <div className="space-y-1.5 border-t px-3 py-3">
                            {own.length === 0 && <p className="text-sm text-muted-foreground">No suggested fixes for this situation. Pick items below.</p>}
                            {own.map((line) => {
                              const key = scenarioLineKey(line.id);
                              const on = cur!.workTypes.has(key);
                              return (
                                <Button
                                  key={line.id}
                                  type="button"
                                  variant="ghost"
                                  role="checkbox"
                                  aria-checked={on}
                                  onClick={() => toggle(key, line.description, scenario.name)}
                                  className="h-auto w-full justify-start gap-2.5 whitespace-normal px-2 py-1.5 text-left"
                                >
                                  <span className={cn('flex size-5 shrink-0 items-center justify-center rounded border', on ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40')}>
                                    {on && <Check className="size-3.5" />}
                                  </span>
                                  <span className="min-w-0 text-sm text-foreground">{line.description}</span>
                                </Button>
                              );
                            })}
                            {picked.length > 0 && (
                              <Button type="button" variant="link" size="sm" className="h-auto px-2 py-1"
                                onClick={() => dispatch({ type: 'CLEAR_SCENARIO', lineIds: own.map(l => scenarioLineKey(l.id)) })}>
                                Remove this situation
                              </Button>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}

          <SectionLabel>{tags.length > 0 ? 'Or pick single items' : 'Scope items'}</SectionLabel>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">
            {scopeOptions.map((sc) => {
              const selected = cur!.workTypes.has(sc!.id);
              return (
                <button
                  key={sc!.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggle(sc!.id, sc!.label)}
                  className={cn(
                    'flex flex-col gap-1.5 p-3 rounded-lg border-[1.5px] text-left min-h-[64px] transition-all relative',
                    selected
                      ? 'bg-state-open-bg border-state-open'
                      : 'bg-background border-border hover:border-state-open/30 hover:bg-state-open-bg',
                  )}
                >
                  {selected && (
                    <span className="absolute top-2 right-2 flex size-[18px] items-center justify-center rounded-full bg-state-open text-primary-foreground">
                      <Check className="size-3" />
                    </span>
                  )}
                  <span className="pr-6 text-[0.82rem] font-bold text-foreground leading-tight">{sc!.label}</span>
                  <span className="text-[0.68rem] text-muted-foreground">{sc!.verbs.join(' · ')}</span>
                </button>
              );
            })}
          </div>

          <SectionLabel>Something else</SectionLabel>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }}
              placeholder="Write the work in one line, for example: Cut in access panel"
              aria-label="Your own scope item"
              data-sasha-target="builder-custom-item"
              maxLength={120}
              className="min-w-0 flex-1"
            />
            <Button type="button" variant="outline" className="shrink-0 gap-1.5" onClick={addCustom} disabled={!customText.trim()} data-sasha-target="builder-custom-add">
              <Plus className="size-4" /> Add item
            </Button>
          </div>
          {customKeys.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {customKeys.map((key) => (
                <li key={key} className="flex items-center justify-between gap-2 rounded-lg border border-state-open bg-state-open-bg px-3 py-1.5">
                  <span className="min-w-0 break-words text-sm font-semibold text-foreground">{cur!.workNames[key]}</span>
                  <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" aria-label={`Remove ${cur!.workNames[key]}`}
                    onClick={() => toggle(key, cur!.workNames[key]!)}>
                    <X className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {cur!.workTypes.size > 0 && (
            <p className="mt-4 text-[0.7rem] font-semibold text-state-open-foreground">
              {cur!.workTypes.size} scope item{cur!.workTypes.size !== 1 ? 's' : ''} selected
            </p>
          )}

          {cur!.workTypes.size > 0 && (
            <div className="mt-5">
              <SectionLabel>Extra notes (optional)</SectionLabel>
              <textarea
                value={cur!.narrative}
                onChange={(e) => dispatch({ type: 'SET_NARRATIVE', narrative: e.target.value })}
                placeholder="Anything the crew needs to know — access, sequencing, finishes, conditions."
                rows={3}
                className="w-full px-3 py-2 rounded-lg border border-border bg-background text-[0.82rem] text-foreground placeholder:text-muted-foreground/70 focus:outline-hidden focus:border-state-open focus:ring-[3px] focus:ring-amber-400/15 resize-y leading-relaxed"
              />
              <p className="mt-1.5 text-[0.65rem] text-muted-foreground">
                Added to every scope item in this order. Prices, materials and equipment are entered on the order after it is created.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
