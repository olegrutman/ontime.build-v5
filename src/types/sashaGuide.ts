export type SashaGuideRole = 'GC' | 'TC' | 'FC' | 'SUPPLIER';

export type SashaGuideAdvance = 'click' | 'route' | 'action' | 'manual';

export type SashaGuideAction =
  | 'field-report-sorted'
  | 'field-report-item-added'
  | 'field-report-material-saved'
  | 'field-report-photos-added'
  | 'field-report-submitted'
  | 'demo-order-opened'
  | 'demo-order-described'
  | 'demo-order-located'
  | 'demo-order-scoped'
  | 'demo-order-pricing-selected'
  | 'demo-order-routed'
  | 'demo-order-created'
  | 'demo-order-labor-priced'
  | 'demo-order-material-priced'
  | 'demo-order-equipment-priced'
  | 'demo-order-submitted'
  | 'demo-order-reviewed'
  | 'demo-order-approved'
  | 'demo-invoice-opened'
  | 'demo-invoice-source-selected'
  | 'demo-invoice-period-set'
  | 'demo-invoice-progress-set'
  | 'demo-invoice-work-described'
  | 'demo-invoice-created'
  | 'demo-invoice-submitted'
  | 'demo-invoice-reviewed'
  | 'demo-invoice-approved'
  | 'demo-invoice-paid'
  | 'demo-contract-opened'
  | 'demo-contract-reviewed'
  | 'demo-contract-sov-built'
  | 'demo-contract-sov-checked'
  | 'demo-contract-sov-locked'
  | 'demo-contract-invoice-started'
  | 'demo-contract-period-set'
  | 'demo-contract-progress-set'
  | 'demo-contract-retainage-shown'
  | 'demo-contract-created'
  | 'demo-contract-submitted'
  | 'demo-contract-approved'
  | 'demo-contract-paid';

export interface SashaGuideStep {
  id: string;
  title: string;
  instruction: string;
  explanation?: string;
  targetSelector?: string;
  route?: (projectId: string | null) => string;
  advanceOn: SashaGuideAdvance;
  action?: SashaGuideAction;
  /** Autoplay may activate this navigation-only control; never use it for saves or submissions. */
  demoAutoNavigate?: boolean;
  /** An isolated test-workspace action performed by Sasha, followed by its matching action event. */
  demoAction?: SashaGuideAction;
  matchPath?: RegExp;
}

export interface SashaGuideDefinition {
  id: string;
  roles: SashaGuideRole[];
  title: string;
  description: string;
  completion: string;
  requiresProject?: boolean;
  /** Runs against the local isolated demo store, never live customer records. */
  demoWorkspace?: 'change-order' | 'invoice' | 'contract-invoice';
  steps: SashaGuideStep[];
}

export type SashaGuideMode = 'interactive' | 'demo';

export interface SashaGuideContextValue {
  role: SashaGuideRole | null;
  availableGuides: SashaGuideDefinition[];
  availableDemos: SashaGuideDefinition[];
  activeGuide: SashaGuideDefinition | null;
  currentStep: SashaGuideStep | null;
  stepIndex: number;
  isComplete: boolean;
  mode: SashaGuideMode;
  isPlaying: boolean;
  demoSpeed: number;
  demoRunId: number;
  startGuide: (guideId: string) => void;
  startDemo: (guideId: string) => void;
  toggleDemoPlayback: () => void;
  setDemoSpeed: (speed: number) => void;
  nextStep: () => void;
  previousStep: () => void;
  stopGuide: () => void;
  finishGuide: () => void;
  isGuideCompleted: (guideId: string) => boolean;
}
