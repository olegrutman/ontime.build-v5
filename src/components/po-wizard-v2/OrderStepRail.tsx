import { Check } from 'lucide-react';

export function OrderStepRail({ steps }: { steps: { label: string; status: 'done' | 'active' | 'upcoming' }[] }) {
  return <nav aria-label="Purchase order progress" className="flex shrink-0 border-b bg-muted/20 px-4 py-3 md:w-40 md:flex-col md:gap-7 md:border-b-0 md:border-r md:px-5 md:py-8">
    {steps.map((step, index) => <div key={step.label} aria-current={step.status === 'active' ? 'step' : undefined} className="flex flex-1 items-center gap-2 md:flex-none">
      <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${step.status === 'upcoming' ? 'border border-border text-muted-foreground' : 'bg-command text-command-foreground'}`}>
        {step.status === 'done' ? <Check className="size-3.5" /> : index + 1}
      </span>
      <span className="min-w-0 text-xs font-semibold md:text-sm"><span className="block">{step.label}</span><span className="hidden text-xs font-normal text-muted-foreground md:block">{step.status === 'done' ? 'Complete' : step.status === 'active' ? 'In progress' : 'Pending'}</span></span>
    </div>)}
  </nav>;
}