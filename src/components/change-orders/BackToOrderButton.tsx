import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Shared labeled back control for every pop-up opened from a change order or
 * work order, so the way out of an item pricing window always reads and looks
 * the same.
 */
export function BackToOrderButton({
  onClick,
  label = 'Back to order',
  className,
}: {
  onClick: () => void;
  label?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn(
        '-ml-2 h-8 w-fit shrink-0 gap-1.5 px-2 text-sm font-medium text-muted-foreground hover:text-foreground',
        className,
      )}
      onClick={onClick}
    >
      <ArrowLeft className="h-4 w-4" /> {label}
    </Button>
  );
}
