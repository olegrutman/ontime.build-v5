import type { ReactNode } from 'react';
import { C } from '@/components/shared/KpiCard';
import { FinancialKpiCard } from './FinancialKpiCard';
import type { ProjectLedger } from '@/lib/kpiLedger';
import { canonicalKpiCards, type CanonicalKpiExtras, type KpiCardKey } from '@/lib/canonicalKpi';

export type { CanonicalKpiExtras };

// How each card looks; what it says comes from canonicalKpiCards, shared with the phone app.
const LOOK: Record<KpiCardKey, { accent: string; icon: string; iconBg: string }> = {
  revenue: { accent: C.amber, icon: '🤝', iconBg: C.amberPale },
  cost: { accent: C.red, icon: '🧱', iconBg: C.redBg },
  forecastMargin: { accent: C.green, icon: '📈', iconBg: C.greenBg },
  billing: { accent: C.blue, icon: '🧾', iconBg: C.blueBg },
  marginToDate: { accent: C.purple, icon: '📊', iconBg: C.purpleBg },
  orders: { accent: C.navy, icon: '📋', iconBg: C.surface2 },
};

/**
 * The six canonical financial cards, identical math for every role. Role-specific
 * cards live in the role overview and use the same `ProjectLedger` terms.
 */
export function CanonicalKpiGrid({ ledger, extras = {}, children }: { ledger: ProjectLedger; extras?: CanonicalKpiExtras | undefined; /** Extra role cards appended to the same grid. */ children?: ReactNode | undefined }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
      {canonicalKpiCards(ledger, extras).map((card, idx) => (
        <FinancialKpiCard
          key={card.key}
          idx={idx}
          label={card.label}
          term={card.term}
          {...LOOK[card.key]}
          valueOverride={card.valueOverride}
          suffix={card.suffix}
          pills={card.pills}
          rows={card.rows}
          footnote={card.footnote}
        />
      ))}
      {children}
    </div>
  );
}
