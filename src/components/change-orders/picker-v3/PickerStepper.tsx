import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PICKER_STEPS } from './types';

interface PickerStepperProps {
  currentStep: number;
  onStepClick: (step: number) => void;
  completedSteps?: Set<number> | undefined;
  steps?: ReadonlyArray<{ num: number; key: string; label: string }> | undefined;
}

export function PickerStepper({ currentStep, onStepClick, completedSteps, steps = PICKER_STEPS }: PickerStepperProps) {
  return (
    <nav aria-label="Order steps" className="bg-background border-b flex flex-wrap items-center gap-1.5 px-3 sm:px-6 py-3.5">
      {steps.map((step, i) => {
        const isDone = completedSteps?.has(step.num) ?? step.num < currentStep;
        const isActive = step.num === currentStep;
        const isRequired = step.num <= 2; // Where + Why are required
        return (
          <div key={step.key} className="contents">
            <Button
              variant="ghost"
              type="button"
              aria-current={isActive ? 'step' : undefined}
              onClick={() => onStepClick(step.num)}
              className={cn(
                'h-auto flex items-center gap-2 px-2.5 py-1.5 rounded-lg shrink-0 transition-all',
                isActive && 'bg-muted/50',
                !isActive && !isDone && 'hover:bg-muted/30',
              )}
            >
              <span
                className={cn(
                  'w-[22px] h-[22px] rounded-full flex items-center justify-center text-[0.7rem] font-bold shrink-0 border-[1.5px] transition-all',
                  isDone && 'bg-state-approved border-state-approved text-primary-foreground',
                  isActive && 'bg-primary border-primary text-primary-foreground ring-4 ring-primary/10',
                  !isDone && !isActive && isRequired && 'bg-state-open-bg border-state-open/30 text-state-open',
                  !isDone && !isActive && !isRequired && 'bg-muted border-border text-muted-foreground',
                )}
              >
                {isDone ? <Check className="h-3 w-3" /> : step.num}
              </span>
              <span
                className={cn(
                  'text-[0.74rem] font-semibold whitespace-nowrap',
                  isDone && 'text-foreground/80',
                  isActive && 'text-primary font-bold',
                  !isDone && !isActive && 'text-muted-foreground',
                )}
              >
                {step.label}
              </span>
            </Button>
            {i < steps.length - 1 && (
              <div
                className={cn(
                  'w-[18px] h-[1.5px] shrink-0 transition-colors',
                  isDone ? 'bg-state-approved' : 'bg-border',
                )}
              />
            )}
          </div>
        );
      })}
    </nav>
  );
}
