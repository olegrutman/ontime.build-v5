import { useSearchParams } from 'react-router-dom';
import { cn } from '@/lib/utils';

export type DashboardTab = 'overview' | 'invoices' | 'orders' | 'purchase-orders';
const TABS: { value: DashboardTab; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'invoices', label: 'Invoices' },
  { value: 'orders', label: 'Change & Work Orders' },
  { value: 'purchase-orders', label: 'Purchase Orders' },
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
    <div role="tablist" aria-label="Dashboard sections" className="grid grid-cols-2 gap-1 rounded-2xl border bg-card p-1 mb-4 sm:flex sm:overflow-x-auto">
      {TABS.map(t => (
        <button
          key={t.value}
          role="tab"
          aria-selected={active === t.value}
          onClick={() => setParams(() => (t.value === 'overview' ? new URLSearchParams() : new URLSearchParams({ tab: t.value })))}
          className={cn(
            'min-w-0 shrink-0 rounded-xl px-3 py-1.5 text-sm font-semibold leading-tight transition-colors',
            active === t.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
