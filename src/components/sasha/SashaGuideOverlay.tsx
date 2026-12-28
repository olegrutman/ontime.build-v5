import { useEffect, useId, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, HelpCircle, Loader2, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GuideSpotlightMask, useGuideTarget } from './SashaGuideSpotlight';
import { SashaDemoPointer } from './SashaDemoPointer';
import { useSashaVoice } from '@/hooks/useSashaVoice';
import { nextSashaDemoSpeed, sashaDemoStepDuration } from '@/lib/sashaDemoPlayback';
import sashaAvatar from '@/assets/sasha-avatar.png';
import type { SashaGuideDefinition, SashaGuideMode, SashaGuideStep } from '@/types/sashaGuide';

interface SashaGuideOverlayProps {
  guide: SashaGuideDefinition;
  step: SashaGuideStep | null;
  stepIndex: number;
  totalSteps: number;
  isComplete: boolean;
  mode: SashaGuideMode;
  isPlaying: boolean;
  demoSpeed: number;
  onTogglePlayback: () => void;
  onDemoSpeedChange: (speed: number) => void;
  onNext: () => void;
  onPrevious: () => void;
  onStop: () => void;
  onFinish: () => void;
  onRestart: () => void;
  /** The control Sasha is acting on right now, when a step performs several actions. */
  spotlightSelector?: string | null | undefined;
  /** Sasha could not find the next control and paused instead of guessing. */
  stalled?: boolean | undefined;
}

export function SashaGuideOverlay({
  guide,
  step,
  stepIndex,
  totalSteps,
  isComplete,
  mode,
  isPlaying,
  demoSpeed,
  onTogglePlayback,
  onDemoSpeedChange,
  onNext,
  onPrevious,
  onStop,
  onFinish,
  onRestart,
  spotlightSelector,
  stalled,
}: SashaGuideOverlayProps) {
  const maskId = `sasha-guide-${useId().replace(/:/g, '')}`;
  const rect = useGuideTarget(spotlightSelector ?? step?.targetSelector, !isComplete);
  const { speak, stop: stopSpeaking, isSpeaking, isPreparing } = useSashaVoice();
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [showWhy, setShowWhy] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const isDemo = mode === 'demo';
  const isTestDrive = !!guide.practice;
  const targetReady = !step?.targetSelector || !!rect;

  useEffect(() => setShowWhy(false), [step?.id]);
  useEffect(() => setMobileExpanded(false), [step?.id, isComplete]);

  useEffect(() => {
    if (!voiceEnabled) return;
    const text = isComplete ? guide.completion : step ? `${step.title}. ${step.instruction}` : '';
    if (text) void speak(text);
  }, [voiceEnabled, isComplete, guide.completion, step?.id, speak]);

  // Autoplay waits for a real visible target, then advances without clicking it.
  // Route-only project selection is handled separately by the guide provider.
  useEffect(() => {
    if (!isDemo || !isPlaying || isComplete || !step || !targetReady || step.advanceOn === 'route' || step.advanceOn === 'action' || step.demoAutoNavigate || step.demoOps?.length) return;
    const timer = window.setTimeout(onNext, sashaDemoStepDuration(step, demoSpeed));
    return () => window.clearTimeout(timer);
  }, [demoSpeed, isComplete, isDemo, isPlaying, onNext, step, targetReady]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // Let an open material picker, photo preview, or other modal consume Escape first.
      if (document.querySelector('[role="dialog"]:not([aria-modal="false"])')) return;
      onStop();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onStop]);

  const cardStyle = useMemo(() => {
    if (!rect || typeof window === 'undefined' || window.innerWidth < 640 || isComplete) return undefined;
    const cardWidth = 384;
    const cardHeight = 310;
    const left = Math.max(16, Math.min(
      rect.right + 18 + cardWidth < window.innerWidth ? rect.right + 18 : rect.left,
      window.innerWidth - cardWidth - 16,
    ));
    const top = Math.max(16, rect.bottom + cardHeight + 18 < window.innerHeight ? rect.bottom + 18 : rect.top - cardHeight - 18);
    return { left, top, width: cardWidth };
  }, [rect, isComplete]);

  const isLast = stepIndex >= totalSteps - 1;
  const compactTitle = isComplete ? 'Demo complete' : step?.title ?? guide.title;

  return (
    <div className="pointer-events-none fixed inset-0 z-[80]" data-sasha-guide-ui>
      {rect && !isComplete && <GuideSpotlightMask rect={rect} maskId={maskId} />}
      {rect && !isComplete && isDemo && <SashaDemoPointer rect={rect} playing={isPlaying} />}

      <section
        role="dialog"
        aria-modal="false"
        aria-label={`Sasha ${isDemo ? 'demo' : 'guide'}: ${compactTitle}`}
        className={`${mobileExpanded ? 'hidden' : 'flex'} pointer-events-auto fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+5.75rem)] h-14 items-center gap-2 rounded-2xl border border-border bg-card px-2.5 text-card-foreground shadow-2xl sm:hidden`}
        data-sasha-guide-compact
      >
        <img src={sashaAvatar} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-primary/25" />
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg py-2 text-left"
          onClick={() => setMobileExpanded(true)}
          aria-label={`Expand Sasha ${isDemo ? 'demo' : 'guide'}`}
          aria-expanded={false}
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11px] font-medium text-muted-foreground">
              {isComplete ? guide.title : `Step ${stepIndex + 1} of ${totalSteps} · ${isDemo ? 'Watch demo' : guide.title}`}
            </span>
            <span className="block truncate text-sm font-semibold">{compactTitle}</span>
          </span>
          <ChevronUp className="h-5 w-5 shrink-0 text-primary" />
        </button>
        {isDemo && !isComplete && (
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 shrink-0 text-primary"
            onClick={onTogglePlayback}
            aria-label={isPlaying ? 'Pause demo' : 'Play demo'}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-10 w-10 shrink-0 text-muted-foreground"
          onClick={onStop}
          aria-label={`Exit ${isDemo ? 'demo' : 'guide'}`}
        >
          <X className="h-4 w-4" />
        </Button>
      </section>

      <section
        role="dialog"
        aria-modal="false"
        aria-label={isComplete ? `${guide.title} complete` : `Sasha ${isDemo ? 'demo' : 'guide'}: ${step?.title ?? guide.title}`}
        className={`${mobileExpanded ? '' : 'hidden '}pointer-events-auto fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom,0px)+5.75rem)] overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl sm:inset-x-auto sm:bottom-auto sm:block sm:w-96`}
        style={cardStyle ?? (isComplete && typeof window !== 'undefined' && window.innerWidth >= 640 ? { right: 24, top: 80, width: 384 } : undefined)}
        data-sasha-guide-expanded
      >
        <div className="flex items-center gap-2 border-b border-border bg-primary px-3 py-3 text-primary-foreground sm:gap-3 sm:px-4">
          <img src={sashaAvatar} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-white/30" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">Sasha · {guide.title}</p>
            <p className="text-[11px] text-primary-foreground/75">
              {isComplete ? (isDemo ? 'Demo complete' : 'Guide complete') : `${isDemo ? (isPlaying ? 'Playing demo' : 'Demo paused') : 'Guide'} · Step ${stepIndex + 1} of ${totalSteps}`}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 text-primary-foreground hover:bg-white/15 hover:text-primary-foreground sm:hidden"
            onClick={() => setMobileExpanded(false)}
            aria-label={`Minimize Sasha ${isDemo ? 'demo' : 'guide'}`}
            title="Minimize"
          >
            <ChevronDown className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
            onClick={() => {
              if (voiceEnabled) stopSpeaking();
              setVoiceEnabled((enabled) => !enabled);
            }}
            aria-label={voiceEnabled ? 'Turn off narration' : 'Hear narration'}
            title={voiceEnabled ? 'Turn off narration' : 'Hear narration'}
          >
            {voiceEnabled ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
            onClick={onStop}
            aria-label={`Exit ${isDemo ? 'demo' : 'guide'}`}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="h-1 bg-muted">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${isComplete ? 100 : ((stepIndex + 1) / totalSteps) * 100}%` }}
          />
        </div>

        <div className="max-h-[45dvh] space-y-3 overflow-y-auto p-4 sm:max-h-none">
          {isComplete ? (
            <>
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-state-approved-bg text-state-approved">
                <Check className="h-5 w-5" />
              </div>
              <h2 className="font-heading text-2xl font-semibold">You’re ready for the next step</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{guide.completion}</p>
            </>
          ) : step ? (
            <>
              {isDemo && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                  {isTestDrive ? <Check className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {isTestDrive ? 'Practice project · sample data only' : 'Watch only · nothing is saved'}
                </div>
              )}
              <h2 className="font-heading text-2xl font-semibold">{step.title}</h2>
              <p className="text-sm leading-relaxed text-foreground">{step.instruction}</p>
              {isTestDrive && !!step.demoOps?.length && isPlaying && (
                <p className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs font-medium text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  Sasha is completing this sample step…
                </p>
              )}
              {stalled && (
                <p className="rounded-lg bg-state-open-bg px-3 py-2 text-xs leading-relaxed text-state-open-foreground">
                  Sasha could not finish this step and stopped instead of guessing. Replay the demo to start over; nothing outside the practice project was changed.
                </p>
              )}
              {!stalled && !step.demoOps?.length && step.targetSelector && !rect && (
                <p className="rounded-lg bg-state-open-bg px-3 py-2 text-xs leading-relaxed text-state-open-foreground">
                  {isDemo ? 'Sasha is waiting for this control to finish loading. Playback will continue when it is visible.' : 'This control is not visible yet. Wait for the page to load, or use Back or Next to continue safely.'}
                </p>
              )}
              {step.explanation && (
                <button
                  type="button"
                  className="flex items-center gap-1.5 text-xs font-medium text-primary"
                  onClick={() => setShowWhy((shown) => !shown)}
                  aria-expanded={showWhy}
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  {showWhy ? 'Hide explanation' : 'Why this step?'}
                </button>
              )}
              {showWhy && step.explanation && (
                <p className="rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">{step.explanation}</p>
              )}
              {(isSpeaking || isPreparing) && <p className="text-xs text-muted-foreground">Sasha is narrating this step…</p>}
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
          {isComplete ? (
            <>
              <Button variant="outline" size="sm" onClick={onRestart} className="gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" /> Replay
              </Button>
              <Button size="sm" onClick={onFinish} className="ml-auto gap-1.5">
                Done <Check className="h-4 w-4" />
              </Button>
            </>
          ) : isDemo ? (
            <>
              <Button variant="ghost" size="sm" onClick={onPrevious} disabled={stepIndex === 0 || isTestDrive} className="gap-1 px-2" aria-label="Previous demo step" title={isTestDrive ? 'Replay the demo to start over' : undefined}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onDemoSpeedChange(nextSashaDemoSpeed(demoSpeed))}
                className="min-w-14 px-2 font-mono"
                aria-label={`Demo speed ${demoSpeed} times. Change speed`}
                title="Change playback speed"
              >
                {demoSpeed}×
              </Button>
              <Button variant="secondary" size="sm" onClick={onTogglePlayback} className="gap-1.5" aria-label={isPlaying ? 'Pause demo' : 'Play demo'}>
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {isPlaying ? 'Pause' : 'Play'}
              </Button>
              {isTestDrive && !isLast ? (
                <span className="ml-auto text-xs font-medium text-muted-foreground">Advances automatically</span>
              ) : (
                <Button size="sm" onClick={onNext} className="ml-auto gap-1.5" aria-label={isLast ? 'Finish demo' : 'Next demo step'}>
                  {isLast ? 'Finish' : 'Next'} {isLast ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
                </Button>
              )}
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={onPrevious} disabled={stepIndex === 0} className="gap-1 px-2">
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              <Button variant="ghost" size="sm" onClick={onStop} className="text-muted-foreground">Exit</Button>
              <Button size="sm" onClick={onNext} className="ml-auto gap-1.5">
                {isLast ? 'Finish' : 'Next'} {isLast ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
              </Button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
