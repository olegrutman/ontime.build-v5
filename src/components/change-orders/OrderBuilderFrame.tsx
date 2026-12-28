import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { BrandLockup } from '@/components/brand/BrandLockup';
import { Button } from '@/components/ui/button';
import { PickerStepper } from './picker-v3/PickerStepper';

interface OrderBuilderFrameProps {
  title: string;
  projectName: string;
  method: string;
  company?: string | undefined;
  steps: ReadonlyArray<{ num: number; key: string; label: string }>;
  currentStep: number;
  completedSteps?: Set<number> | undefined;
  onStepClick: (step: number) => void;
  onExit: () => void;
  onBack: () => void;
  onNext: () => void;
  onSubmit: () => void;
  canNext?: boolean | undefined;
  canSubmit: boolean;
  isSubmitting: boolean;
  aside: ReactNode;
  children: ReactNode;
}

export function OrderBuilderFrame({ title, projectName, method, company, steps, currentStep,
  completedSteps, onStepClick, onExit, onBack, onNext, onSubmit, canNext = true,
  canSubmit, isSubmitting, aside, children }: OrderBuilderFrameProps) {
  const isReview = currentStep === steps.length;
  const navigation = (
    <div className="flex items-center gap-2">
      <Button variant="outline" className="flex-1 gap-1.5" onClick={onBack} disabled={currentStep === 1 || isSubmitting}>
        <ArrowLeft className="size-4 shrink-0" /> Back
      </Button>
      <Button className="flex-1 gap-1.5" onClick={isReview ? onSubmit : onNext}
        data-sasha-target={isReview ? 'builder-create-draft' : 'builder-next'}
        disabled={isSubmitting || (isReview ? !canSubmit : !canNext)}>
        {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : isReview ? <Check className="size-4" /> : null}
        {isSubmitting ? 'Saving…' : isReview ? 'Create draft' : 'Next'}
        {!isReview && <ArrowRight className="size-4 shrink-0" />}
      </Button>
    </div>
  );
  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 bg-muted/30">
        <div className="sticky top-0 z-10">
          <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-background px-4 py-3 sm:px-6">
            <BrandLockup className="shrink-0" logoClassName="h-6 w-6" wordmarkClassName="hidden lg:inline text-[1rem]" />
            <Button variant="outline" size="icon" onClick={onExit} aria-label="Back to start options" className="shrink-0">
              <ArrowLeft className="size-4" />
            </Button>
            <div className="min-w-[160px] flex-1">
              <p className="truncate text-xs text-muted-foreground">{projectName} › {method}</p>
              <h1 className="font-heading text-2xl font-extrabold leading-tight text-foreground">{title}</h1>
            </div>
            {company && <span className="max-w-full break-words rounded-lg border bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">Creating as {company}</span>}
          </header>
          <PickerStepper steps={steps} currentStep={currentStep} onStepClick={onStepClick} completedSteps={completedSteps} />
        </div>
        <main className="space-y-4 px-4 py-5 pb-40 sm:px-6 lg:pb-10">{children}</main>
      </div>
      <aside className="sticky top-0 hidden h-screen min-w-0 flex-col border-l bg-background lg:flex">
        <div className="min-h-0 flex-1 overflow-y-auto">{aside}</div>
        <div className="border-t p-3.5">{navigation}</div>
      </aside>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background p-3 shadow-sm lg:hidden">
        <p className="mb-2 text-center text-xs text-muted-foreground">Step {currentStep} of {steps.length} · {steps[currentStep - 1]?.label}</p>
        {navigation}
      </div>
    </div>
  );
}