import { useSearchParams } from '@/lib/router-compat';
import { LayoutDashboard, ReceiptText, ClipboardList, ShoppingCart, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type DashboardTab = 'overview' | 'invoices' | 'orders' | 'purchase-orders';
const TABS: { value: DashboardTab; label: string; icon: LucideIcon }[] = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'invoices', label: 'Invoices', icon: ReceiptText },
  { value: 'orders', label: 'Change & Work Orders', icon: ClipboardList },
  { value: 'purchase-orders', label: 'Purchase Orders', icon: ShoppingCart },
];

export function useDashboardTab(): DashboardTab {
  const [params] = useSearchParams();
  const t = params.get('tab') as DashboardTab;
  return TABS.some(x => x.value === t) ? t : 'overview';
}

export function DashboardTabs() {
  const [, setParams] = useSearchParams();
  const active = useDashboardTab();
  return (
    <div role="tablist" aria-label="Dashboard sections" className="grid grid-cols-4 gap-1 rounded-2xl border bg-card p-1 mb-4 sm:flex sm:overflow-x-auto">
      {TABS.map(t => (
        <Tooltip key={t.value}>
        <TooltipTrigger asChild>
        <Button
          variant="ghost"
          role="tab"
          aria-label={t.label}
          aria-selected={active === t.value}
          onClick={() => setParams(() => (t.value === 'overview' ? new URLSearchParams() : new URLSearchParams({ tab: t.value })))}
          className={cn(
            'h-11 min-w-0 shrink-0 rounded-xl px-3 py-1.5 text-sm font-semibold leading-tight transition-colors sm:h-9',
            active === t.value ? 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <t.icon aria-hidden="true" className="size-5 sm:hidden" />
          <span className="hidden sm:inline">{t.label}</span>
        </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="sm:hidden">{t.label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
