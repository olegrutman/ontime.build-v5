import { useNavigate } from '@/lib/router-compat';
import { OntimeLogo } from '@/components/ui/OntimeLogo';
import { cn } from '@/lib/utils';

interface BrandLockupProps {
  /** Extra classes for the whole lockup (margins, alignment). */
  className?: string | undefined;
  /** Size classes for the logo mark. */
  logoClassName?: string | undefined;
  /** Size and visibility classes for the wordmark. */
  wordmarkClassName?: string | undefined;
  /** Where a click goes. Defaults to the dashboard; pass null for a static mark. */
  to?: string | null | undefined;
}

/**
 * The Ontime.build mark — icon plus wordmark.
 * Every signed-in screen shows it so the brand never disappears mid-flow.
 */
export function BrandLockup({
  className,
  logoClassName = 'h-7 w-7',
  wordmarkClassName = 'text-[1.05rem]',
  to = '/dashboard',
}: BrandLockupProps) {
  const navigate = useNavigate();

  const inner = (
    <>
      <OntimeLogo className={cn('shrink-0', logoClassName)} />
      <span
        className={cn(
          'font-heading font-extrabold tracking-[-0.3px] leading-none whitespace-nowrap',
          wordmarkClassName,
        )}
      >
        Ontime<span className="text-primary">.build</span>
      </span>
    </>
  );

  if (!to) {
    return <span className={cn('inline-flex items-center gap-2.5', className)}>{inner}</span>;
  }

  return (
    <button
      type="button"
      onClick={() => navigate(to)}
      aria-label="Ontime.build — go to dashboard"
      className={cn('inline-flex items-center gap-2.5 transition-opacity hover:opacity-80', className)}
    >
      {inner}
    </button>
  );
}
