export type SashaGuideRole = 'GC' | 'TC' | 'FC' | 'SUPPLIER';

export type SashaGuideAdvance = 'click' | 'route' | 'action' | 'manual';

export type SashaGuideAction =
  | 'field-report-sorted'
  | 'field-report-item-added'
  | 'field-report-material-saved'
  | 'field-report-photos-added'
  | 'field-report-submitted';

/** One visible action Sasha performs on a real page during a practice-project demo. */
export type SashaDemoOp =
  | { do: 'click'; target: string }
  | { do: 'type'; target: string; text: string }
  | { do: 'waitFor'; target: string }
  | { do: 'pause'; ms: number }
  /** The sample partner company's step, which a real partner would do from their own account. */
  | { do: 'partner-approve-order' };

export interface SashaGuideStep {
  id: string;
  title: string;
  instruction: string;
  explanation?: string | undefined;
  targetSelector?: string | undefined;
  route?: ((projectId: string | null) => string) | undefined;
  advanceOn: SashaGuideAdvance;
  action?: SashaGuideAction | undefined;
  /** Autoplay may activate this navigation-only control; never use it for saves or submissions. */
  demoAutoNavigate?: boolean | undefined;
  /** What Sasha does on the real page for this step. Allowed only in practice-project demos. */
  demoOps?: SashaDemoOp[] | undefined;
  matchPath?: RegExp | undefined;
}

export interface SashaGuideDefinition {
  id: string;
  roles: SashaGuideRole[];
  title: string;
  description: string;
  completion: string;
  requiresProject?: boolean | undefined;
  /** Plays on the real pages inside the company's labelled practice project; sample records are saved there only. */
  practice?: boolean | undefined;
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
  startDemo: (guideId: string) => void | Promise<void>;
  toggleDemoPlayback: () => void;
  setDemoSpeed: (speed: number) => void;
  nextStep: () => void;
  previousStep: () => void;
  stopGuide: () => void;
  finishGuide: () => void;
  isGuideCompleted: (guideId: string) => boolean;
}
