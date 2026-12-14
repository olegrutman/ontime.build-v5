import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Sparkles, FileText, ListChecks, ArrowRight, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { coLabel, docTypeFromMode } from '@/lib/coLabel';
import { BrandLockup } from '@/components/brand/BrandLockup';

type Mode = 'guided' | 'describe' | 'manual';

const cards: Array<{
  mode: Mode;
  title: string;
  desc: string;
  cta: string;
  Icon: typeof FileText;
  accent: { border: string; iconBg: string; iconText: string; hoverIcon: string; cta: string };
}> = [
  {
    mode: 'describe',
    title: 'Describe the work',
    desc: 'Type, paste, or speak.',
    cta: 'Start describing',
    Icon: FileText,
    accent: {
      border: 'hover:border-state-open/30',
      iconBg: 'bg-state-open-bg',
      iconText: 'text-state-open',
      hoverIcon: 'group-hover:bg-state-open group-hover:text-primary-foreground',
      cta: 'text-state-open',
    },
  },
  {
    mode: 'guided',
    title: 'Guided',
    desc: 'Answer questions about the work and location.',
    cta: 'Start guided',
    Icon: Sparkles,
    accent: {
      border: 'hover:border-type-sov/30',
      iconBg: 'bg-type-sov/10',
      iconText: 'text-type-sov',
      hoverIcon: 'group-hover:bg-type-sov group-hover:text-primary-foreground',
      cta: 'text-type-sov',
    },
  },
  {
    mode: 'manual',
    title: 'Pick items',
    desc: 'Select the work items from the catalog.',
    cta: 'Open picker',
    Icon: ListChecks,
    accent: {
      border: 'hover:border-state-approved/30',
      iconBg: 'bg-state-approved-bg',
      iconText: 'text-state-approved',
      hoverIcon: 'group-hover:bg-state-approved group-hover:text-primary-foreground',
      cta: 'text-state-approved',
    },
  },
];

/**
 * Single front door for creating a Change Order / Work Order.
 * Every role (GC, TC, FC) lands here and picks how to start, so the entry
 * experience is identical regardless of which button was pressed.
 */
export default function CONewStartPage() {
  const { id: projectId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const reason = searchParams.get('reason');

  const { data: project } = useQuery({
    queryKey: ['project-contract-mode', projectId],
    enabled: !!projectId,
    queryFn: async () => {
      if (!projectId) return null;
      const { data } = await supabase
        .from('projects')
        .select('contract_mode')
        .eq('id', projectId)
        .maybeSingle();
      return data;
    },
  });

  const dt = docTypeFromMode(project?.contract_mode === 'tm');
  const label = coLabel(dt, false);

  const suffix = reason ? `?reason=${reason}` : '';

  const pick = (mode: Mode) => {
    const base = `/project/${projectId}/change-orders`;
    if (mode === 'guided') navigate(`${base}/guided${suffix}`);
    else if (mode === 'manual') navigate(`${base}/new/manual${suffix}`);
    else navigate(`${base}/new${suffix}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-36 md:pb-10">
        <div className="flex items-center justify-between gap-3 mb-4">
          <BrandLockup logoClassName="h-6 w-6" wordmarkClassName="text-[1rem]" />
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5"
            onClick={() => navigate(`/project/${projectId}/change-orders`)}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
        </div>

        <div className="flex items-end justify-between gap-3 flex-wrap mb-5 sm:mb-7">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground">
              New {label}
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-1">Pick how you want to start.</p>
          </div>
          <span className="hidden sm:inline-block px-3 py-1 bg-muted text-muted-foreground text-[10px] font-bold uppercase tracking-widest rounded-full">
            {cards.length} ways to start
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
          {cards.map(({ mode, title, desc, cta, Icon, accent }) => (
            <Button
              variant="outline"
              key={mode}
              type="button"
              data-sasha-target={`change-order-${mode}`}
              onClick={() => pick(mode)}
              className={cn(
                'group relative min-w-0 h-auto whitespace-normal flex flex-col items-start text-left p-5 bg-card hover:bg-card border border-border rounded-2xl shadow-sm',
                'transition-all duration-300 cursor-pointer hover:shadow-xl hover:-translate-y-1',
                accent.border,
              )}
            >
              <div
                className={cn(
                  'w-12 h-12 rounded-2xl flex items-center justify-center mb-4 transition-colors duration-300',
                  accent.iconBg,
                  accent.iconText,
                  accent.hoverIcon,
                )}
              >
                <Icon className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-foreground mb-1.5">{title}</h3>
              <p className="w-full whitespace-normal text-sm text-muted-foreground leading-relaxed mb-4">{desc}</p>
              <span
                className={cn(
                  'mt-auto inline-flex items-center text-sm font-semibold',
                  accent.cta,
                )}
              >
                {cta}
                <ArrowRight className="w-4 h-4 ml-1" />
              </span>
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
