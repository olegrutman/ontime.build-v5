/**
 * The project menu as plain data: which sections a company sees on a project and in what order.
 * The website's project sidebar adds icons to it; the phone's project menu reads the same list.
 */
export interface ProjectNavEntry {
  key: string;
  label: string;
  route: string;
  featureKey?: string | undefined;
  premium?: boolean | undefined;
}

export interface ProjectNavGroup {
  key: string;
  /** Empty label = primary block, rendered without a header. */
  label?: string | undefined;
  items: ProjectNavEntry[];
}

const ITEMS = {
  reports: { key: 'reports', label: 'Reports', route: 'reports' },
  overview: { key: 'overview', label: 'Overview', route: 'overview' },
  changeOrders: (isTM: boolean): ProjectNavEntry => ({
    key: 'change-orders',
    label: isTM ? 'Work Orders' : 'Change Orders',
    route: 'change-orders',
    featureKey: 'change_orders',
  }),
  invoices: { key: 'invoices', label: 'Invoices', route: 'invoices', featureKey: 'invoicing' },
  purchaseOrders: { key: 'purchase-orders', label: 'Purchase Orders', route: 'purchase-orders', featureKey: 'purchase_orders' },
  sov: { key: 'sov', label: 'Schedule of Values', route: 'sov', featureKey: 'sov_contracts' },
  estimates: { key: 'estimates', label: 'Estimates', route: 'estimates', featureKey: 'supplier_estimates' },
  schedule: { key: 'schedule', label: 'Schedule', route: 'schedule', featureKey: 'schedule_gantt', premium: true },
  dailyReports: { key: 'daily-reports', label: 'Field Reports', route: 'daily-reports' },
  crewTracker: { key: 'crew-tracker', label: 'Crew Tracker', route: 'crew-tracker' },
  rfis: { key: 'rfis', label: 'RFIs', route: 'rfis', premium: true },
  returns: { key: 'returns', label: 'Returns', route: 'returns', featureKey: 'returns_tracking' },
  backcharges: { key: 'backcharges', label: 'Backcharges', route: 'backcharges' },
  paymentApps: { key: 'payment-apps', label: 'Payment Apps', route: 'payment-apps' },
  team: { key: 'team', label: 'Team', route: 'team' },
  projectInfo: { key: 'setup', label: 'Project Info', route: 'setup' },
  settings: { key: 'settings', label: 'Settings', route: 'settings' },
} satisfies Record<string, ProjectNavEntry | ((isTM: boolean) => ProjectNavEntry)>;

/**
 * Nav is ordered by frequency of use, not by taxonomy:
 *  - primary block (no header) = the 3 places a user lives in daily
 *  - two labelled groups = periodic work
 *  - "More" = long tail, collapsed by default
 * Each destination appears exactly once — no pinned duplicates.
 */
export function projectNavGroups(isTM: boolean, isSupplier: boolean, isFC = false): { groups: ProjectNavGroup[]; more: ProjectNavEntry[] } {
  if (isSupplier) {
    return {
      groups: [
        { key: 'primary', items: [ITEMS.overview, ITEMS.estimates, ITEMS.purchaseOrders] },
        { key: 'financials', label: 'Financials', items: [ITEMS.invoices, ITEMS.returns] },
      ],
      more: [ITEMS.reports, ITEMS.team, ITEMS.projectInfo, ITEMS.settings],
    };
  }

  // Crews execute work and bill their hirer. They never own the
  // contract-level money surfaces (SOV, POs, backcharges, payment apps).
  if (isFC) {
    return {
      groups: [
        { key: 'primary', items: [ITEMS.overview, ITEMS.dailyReports, ITEMS.changeOrders(isTM), ITEMS.invoices] },
        // Crews see the Schedule of Values for their own contract (read-only).
        ...(!isTM ? [{ key: 'financials', label: 'Financials', items: [ITEMS.sov] }] : []),
        { key: 'field', label: 'Field', items: [ITEMS.crewTracker, ITEMS.schedule] },
      ],
      more: [ITEMS.reports, ITEMS.rfis, ITEMS.team, ITEMS.projectInfo, ITEMS.settings],
    };
  }

  return {
    groups: [
      { key: 'primary', items: [ITEMS.overview, ITEMS.dailyReports, ITEMS.changeOrders(isTM), ITEMS.invoices] },
      {
        key: 'financials',
        label: 'Financials',
        items: [ITEMS.purchaseOrders, ...(!isTM ? [ITEMS.sov] : []), ITEMS.estimates],
      },
      { key: 'field', label: 'Field', items: [ITEMS.schedule] },
    ],
    more: [
      ITEMS.reports,
      ITEMS.rfis,
      ITEMS.returns,
      ITEMS.backcharges,
      ITEMS.paymentApps,
      ITEMS.team,
      ITEMS.projectInfo,
      ITEMS.settings,
    ],
  };
}
