import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { runSashaDemoOp, sashaOpTarget } from '@/lib/sashaDemoOps';
import { sashaDemoStepDuration } from '@/lib/sashaDemoPlayback';
import { useLocation, useNavigate } from '@/lib/router-compat';
import { useAuth } from '@/hooks/useAuth';
import { useDemo } from '@/contexts/DemoContext';
import { demosForRole, guidesForRole, resolveGuideSteps } from '@/data/sashaGuides';
import { markGuideCompleted, pathMatches, readCompletedGuides } from '@/lib/sashaGuideProgress';
import { SASHA_GUIDE_ACTION_EVENT } from '@/lib/sashaGuideActions';
import { findGuideSpotlightTarget } from '@/lib/sashaGuideDom';
import { sashaDemoRouteDelay } from '@/lib/sashaDemoPlayback';
import type { SashaGuideContextValue, SashaGuideDefinition, SashaGuideMode, SashaGuideRole, SashaGuideStep } from '@/types/sashaGuide';
import { SashaGuideOverlay } from '@/components/sasha/SashaGuideOverlay';

const SashaGuideContext = createContext<SashaGuideContextValue | undefined>(undefined);

const ROLES: SashaGuideRole[] = ['GC', 'TC', 'FC', 'SUPPLIER'];

export function SashaGuideProvider({ children }: { children: ReactNode }) {
  const { user, userOrgRoles } = useAuth();
  const { isDemoMode, demoRole } = useDemo();
  const location = useLocation();
  const navigate = useNavigate();
  const candidateRole = isDemoMode ? demoRole : userOrgRoles[0]?.organization?.type;
  const role = ROLES.includes(candidateRole as SashaGuideRole) ? candidateRole as SashaGuideRole : null;
  const ownerId = user?.id ?? (isDemoMode ? `demo-${demoRole ?? 'guest'}` : null);
  const availableGuides = useMemo(() => guidesForRole(role), [role]);
  const availableDemos = useMemo(() => demosForRole(role), [role]);
  const currentProjectId = location.pathname.match(/^\/project\/([^/]+)/)?.[1] ?? null;

  const [activeGuide, setActiveGuide] = useState<SashaGuideDefinition | null>(null);
  const [activeSteps, setActiveSteps] = useState<SashaGuideStep[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [mode, setMode] = useState<SashaGuideMode>('interactive');
  const [isPlaying, setIsPlaying] = useState(false);
  const [demoSpeed, setDemoSpeed] = useState(1);
  const [demoRunId, setDemoRunId] = useState(0);
  const [completedGuides, setCompletedGuides] = useState<string[]>(() => readCompletedGuides(ownerId));
  const queryClient = useQueryClient();
  /** The company's practice project; practice demos act there and nowhere else. */
  const [practiceProjectId, setPracticeProjectId] = useState<string | null>(null);
  const [opTarget, setOpTarget] = useState<string | null>(null);
  const [stalled, setStalled] = useState(false);
  const opsProgress = useRef({ key: '', index: 0 });
  const routedStep = useRef('');

  useEffect(() => setCompletedGuides(readCompletedGuides(ownerId)), [ownerId]);

  const stopGuide = useCallback(() => {
    setActiveGuide(null);
    setActiveSteps([]);
    setStepIndex(0);
    setIsComplete(false);
    setMode('interactive');
    setIsPlaying(false);
    setDemoSpeed(1);
    setOpTarget(null);
    setStalled(false);
  }, []);

  useEffect(() => {
    const available = mode === 'demo' ? availableDemos : availableGuides;
    if (activeGuide && !available.some((guide) => guide.id === activeGuide.id)) stopGuide();
  }, [activeGuide, availableDemos, availableGuides, mode, stopGuide]);

  const completeGuide = useCallback(() => {
    if (!activeGuide) return;
    // Watching a demo is not the same as completing the hands-on workflow.
    if (mode === 'interactive') setCompletedGuides(markGuideCompleted(ownerId, activeGuide.id));
    setIsPlaying(false);
    setIsComplete(true);
  }, [activeGuide, mode, ownerId]);

  const nextStep = useCallback(() => {
    if (isComplete) return;
    if (stepIndex >= activeSteps.length - 1) completeGuide();
    else setStepIndex((index) => index + 1);
  }, [activeSteps.length, completeGuide, isComplete, stepIndex]);

  const previousStep = useCallback(() => {
    setIsComplete(false);
    setStepIndex((index) => Math.max(0, index - 1));
  }, []);

  const startGuide = useCallback((guideId: string) => {
    const guide = availableGuides.find((candidate) => candidate.id === guideId);
    if (!guide) return;
    setActiveGuide(guide);
    setActiveSteps(resolveGuideSteps(guide, currentProjectId));
    setStepIndex(0);
    setIsComplete(false);
    setMode('interactive');
    setIsPlaying(false);
    setDemoSpeed(1);
  }, [availableGuides, currentProjectId]);

  const startDemo = useCallback(async (guideId: string) => {
    const guide = availableDemos.find((candidate) => candidate.id === guideId);
    if (!guide) return;
    let projectId = currentProjectId;
    if (guide.practice) {
      const { data, error } = await supabase.rpc('ensure_practice_project');
      if (error || !data) {
        toast.error('The practice project could not be opened. Please try again.');
        return;
      }
      projectId = data as string;
      setPracticeProjectId(projectId);
      void queryClient.invalidateQueries();
    }
    opsProgress.current = { key: '', index: 0 };
    setOpTarget(null);
    setStalled(false);
    setActiveGuide(guide);
    setActiveSteps(resolveGuideSteps(guide, projectId));
    setStepIndex(0);
    setIsComplete(false);
    setMode('demo');
    setIsPlaying(true);
    setDemoSpeed(1);
    setDemoRunId((runId) => runId + 1);
  }, [availableDemos, currentProjectId, queryClient]);

  const finishGuide = useCallback(() => stopGuide(), [stopGuide]);
  const toggleDemoPlayback = useCallback(() => { setStalled(false); setIsPlaying((playing) => !playing); }, []);
  const currentStep = isComplete ? null : activeSteps[stepIndex] ?? null;

  useEffect(() => {
    if (!activeGuide || !currentStep || isComplete) return;
    // A route-advancing step already satisfied by the current page must not be redirected away.
    if (currentStep.advanceOn === 'route' && pathMatches(currentStep.matchPath, location.pathname)) return;
    if (activeGuide.practice) {
      // Sasha's own actions move between pages; send her to a step's page only once, when it begins.
      const key = `${demoRunId}:${currentStep.id}`;
      if (routedStep.current === key) return;
      routedStep.current = key;
    }
    const destination = currentStep.route?.(activeGuide.practice ? practiceProjectId : currentProjectId);
    if (destination && destination !== location.pathname) navigate(destination);
  }, [activeGuide, currentStep, currentProjectId, demoRunId, isComplete, location.pathname, navigate, practiceProjectId]);

  // Practice demos: Sasha performs each step's actions on the real page, in order, then moves on.
  // Progress is kept per step so pausing and resuming never repeats an action.
  useEffect(() => {
    if (mode !== 'demo' || !isPlaying || isComplete || !activeGuide?.practice || !currentStep?.demoOps?.length) return;
    const ops = currentStep.demoOps;
    const key = `${demoRunId}:${currentStep.id}`;
    if (opsProgress.current.key !== key) opsProgress.current = { key, index: 0 };
    let cancelled = false;
    const started = Date.now();
    const pause = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, Math.round(ms / Math.max(0.5, demoSpeed))));

    const partnerApproveOrder = async () => {
      const orderId = window.location.pathname.match(/\/change-orders\/([0-9a-f-]{36})/i)?.[1];
      if (!orderId) return false;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const { error } = await supabase.rpc('practice_partner_approve_order', { _co_id: orderId });
        if (!error) {
          await queryClient.invalidateQueries();
          return true;
        }
        // The order may still be on its way from Draft to Submitted.
        if (!/submitted/i.test(error.message)) return false;
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
      }
      return false;
    };

    void (async () => {
      await pause(1600);
      while (!cancelled && opsProgress.current.index < ops.length) {
        const op = ops[opsProgress.current.index];
        setOpTarget(sashaOpTarget(op!));
        const result = await runSashaDemoOp(op!, { isCancelled: () => cancelled, speed: demoSpeed, partnerApproveOrder });
        if (result === 'done' && opsProgress.current.key === key) opsProgress.current.index += 1;
        if (cancelled || result === 'cancelled') return;
        if (result === 'failed') {
          setStalled(true);
          setIsPlaying(false);
          return;
        }
        await pause(650);
      }
      if (cancelled) return;
      setOpTarget(null);
      const remaining = sashaDemoStepDuration(currentStep, demoSpeed) - (Date.now() - started);
      await new Promise((resolve) => window.setTimeout(resolve, Math.max(1500, remaining)));
      if (!cancelled) nextStep();
    })();

    return () => { cancelled = true; };
  }, [activeGuide, currentStep, demoRunId, demoSpeed, isComplete, isPlaying, mode, nextStep, queryClient]);

  useEffect(() => { setOpTarget(null); }, [currentStep?.id]);

  useEffect(() => {
    if (!activeGuide || !currentStep || currentStep.advanceOn !== 'route') return;
    if (pathMatches(currentStep.matchPath, location.pathname)) nextStep();
  }, [activeGuide, currentStep, location.pathname, nextStep]);

  // Autoplay clicks only explicitly approved navigation: project selection and opening an order.
  // Every other step advances without activating its highlighted control.
  useEffect(() => {
    if (mode !== 'demo' || !isPlaying || isComplete || !currentStep) return;
    const isRouteSelection = currentStep.advanceOn === 'route';
    if (!isRouteSelection && !currentStep.demoAutoNavigate) return;
    if (isRouteSelection && pathMatches(currentStep.matchPath, location.pathname)) return;
    const timer = window.setTimeout(() => {
      if (!currentStep.targetSelector) return;
      findGuideSpotlightTarget(currentStep.targetSelector)?.click();
    }, sashaDemoRouteDelay(demoSpeed));
    return () => window.clearTimeout(timer);
  }, [currentStep, demoSpeed, isComplete, isPlaying, location.pathname, mode]);

  useEffect(() => {
    if (!activeGuide || !currentStep || currentStep.advanceOn !== 'action' || !currentStep.action) return;
    const expectedAction = currentStep.action;
    const onAction = (event: Event) => {
      if ((event as CustomEvent<string>).detail === expectedAction) nextStep();
    };
    window.addEventListener(SASHA_GUIDE_ACTION_EVENT, onAction);
    return () => window.removeEventListener(SASHA_GUIDE_ACTION_EVENT, onAction);
  }, [activeGuide, currentStep, nextStep]);

  useEffect(() => {
    if (!activeGuide || !currentStep || currentStep.advanceOn !== 'click' || !currentStep.targetSelector) return;
    const onClick = (event: MouseEvent) => {
      const eventTarget = event.target as HTMLElement | null;
      if (eventTarget?.closest('[data-sasha-guide-ui]')) return;
      // Any matching control counts, including copies inside phone sheets.
      if (eventTarget?.closest(currentStep.targetSelector!)) nextStep();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [activeGuide, currentStep, nextStep]);

  const value = useMemo<SashaGuideContextValue>(() => ({
    role,
    availableGuides,
    availableDemos,
    activeGuide,
    currentStep,
    stepIndex,
    isComplete,
    mode,
    isPlaying,
    demoSpeed,
    demoRunId,
    startGuide,
    startDemo,
    toggleDemoPlayback,
    setDemoSpeed,
    nextStep,
    previousStep,
    stopGuide,
    finishGuide,
    isGuideCompleted: (guideId) => completedGuides.includes(guideId),
  }), [role, availableGuides, availableDemos, activeGuide, currentStep, stepIndex, isComplete, mode, isPlaying, demoSpeed, demoRunId, startGuide, startDemo, toggleDemoPlayback, nextStep, previousStep, stopGuide, finishGuide, completedGuides]);

  return (
    <SashaGuideContext.Provider value={value}>
      {children}
      {activeGuide && (
        <SashaGuideOverlay
          guide={activeGuide}
          step={currentStep}
          stepIndex={stepIndex}
          totalSteps={activeSteps.length}
          isComplete={isComplete}
          mode={mode}
          isPlaying={isPlaying}
          demoSpeed={demoSpeed}
          onTogglePlayback={toggleDemoPlayback}
          onDemoSpeedChange={setDemoSpeed}
          onNext={nextStep}
          onPrevious={previousStep}
          onStop={stopGuide}
          onFinish={finishGuide}
          onRestart={() => mode === 'demo' ? void startDemo(activeGuide.id) : startGuide(activeGuide.id)}
          spotlightSelector={opTarget}
          stalled={stalled}
        />
      )}
    </SashaGuideContext.Provider>
  );
}

export function useSashaGuide() {
  const context = useContext(SashaGuideContext);
  if (!context) throw new Error('useSashaGuide must be used within SashaGuideProvider');
  return context;
}
