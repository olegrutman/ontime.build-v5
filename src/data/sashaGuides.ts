import type { SashaGuideDefinition, SashaGuideRole, SashaGuideStep } from '@/types/sashaGuide';

const PROJECT_PATTERN = /^\/project\/[^/]+(?:\/|$)/;

const selectProjectStep: SashaGuideStep = {
  id: 'select-project',
  title: 'Choose your project',
  instruction: 'Open the project you want to work on. I’ll pick up the guide there.',
  explanation: 'Guides use your real project and permissions, so you learn the exact controls available to your company.',
  targetSelector: '[data-sasha-target="dashboard-projects"]',
  route: () => '/dashboard',
  advanceOn: 'route',
  matchPath: PROJECT_PATTERN,
};

const navStep = (
  id: string,
  section: 'change-orders' | 'daily-reports' | 'purchase-orders' | 'invoices' | 'overview',
  title: string,
  instruction: string,
): SashaGuideStep => ({
  id,
  title,
  instruction,
  targetSelector: `[data-sasha-target="project-nav-${section}"]`,
  route: (projectId) => projectId ? `/project/${projectId}/overview` : '/dashboard',
  advanceOn: 'click',
});

const createOrderSteps: SashaGuideStep[] = [
  navStep('open-orders', 'change-orders', 'Open work items', 'Open Change Orders or Work Orders. This is where extra scope, labor, materials, equipment, review, and billing stay connected.'),
  {
    id: 'new-order',
    title: 'Start a new order',
    instruction: 'Choose New. You’ll pick how to describe the work before adding pricing.',
    targetSelector: '[data-sasha-target="create-change-order"]',
    route: (projectId) => projectId ? `/project/${projectId}/change-orders` : '/dashboard',
    advanceOn: 'click',
  },
  {
    id: 'choose-method',
    title: 'Choose how to begin',
    instruction: 'Choose Step-by-step builder for location, scope and routing, or another option that fits the information you have. Pricing comes later on the order page.',
    targetSelector: '[data-sasha-target="change-order-builder"]',
    route: (projectId) => projectId ? `/project/${projectId}/change-orders/start` : '/dashboard',
    advanceOn: 'click',
  },
  {
    id: 'guided-builder',
    title: 'Build the scope and routing',
    instruction: 'The builder walks through the location, the part of the building, what happened and the work, the cause, pricing and review. Sasha stops here so no draft is created during the demo.',
    targetSelector: '[data-sasha-target="guided-order-builder"]',
    route: (projectId) => projectId ? `/project/${projectId}/change-orders/builder` : '/dashboard',
    advanceOn: 'manual',
  },
];

const fieldReportSteps: SashaGuideStep[] = [
  navStep('open-field-reports', 'daily-reports', 'Open Field Reports', 'Open Field Reports to record progress, hours, material requests, issues, and site photos without prices.'),
  {
    id: 'new-field-report',
    title: 'Start today’s report',
    instruction: 'Choose New Field Report. If today’s draft already exists, this opens it instead of creating a duplicate.',
    targetSelector: '[data-sasha-target="new-field-report"]',
    route: (projectId) => projectId ? `/project/${projectId}/daily-reports` : '/dashboard',
    advanceOn: 'click',
  },
  {
    id: 'field-report-update',
    title: 'Tell the story of the day',
    instruction: 'Type or record what happened, then choose Sort into items. Check the suggested items carefully; Sasha never adds prices or invents details.',
    explanation: 'The draft is visible only to your company and its reviewing company. Individual items reach the project only after review and release.',
    targetSelector: '[data-sasha-target="field-report-update"]',
    advanceOn: 'action',
    action: 'field-report-sorted',
  },
  {
    id: 'field-report-manual-entry',
    title: 'Add hours, progress, or a blocker',
    instruction: 'Choose an update type, describe it, and add its location or quantity when known. Choose Add item, then repeat for anything else that happened.',
    targetSelector: '[data-sasha-target="field-report-manual-entry"]',
    advanceOn: 'action',
    action: 'field-report-item-added',
  },
  {
    id: 'field-report-materials',
    title: 'Request exact materials',
    instruction: 'Choose materials, select the supplier catalog, exact product and quantity, then Add to report. The reviewing company creates and sends the order—this does not mark it Ordered.',
    explanation: 'Use only known specifications and quantities. Prices stay out of Field Reports.',
    targetSelector: '[data-sasha-target="field-report-materials"]',
    advanceOn: 'action',
    action: 'field-report-material-saved',
  },
  {
    id: 'field-report-photos',
    title: 'Attach field photos',
    instruction: 'Choose Add photos for useful jobsite evidence. Photos stay private with the report and can be linked to resulting work or material orders.',
    targetSelector: '[data-sasha-target="field-report-photos"]',
    advanceOn: 'action',
    action: 'field-report-photos-added',
  },
  {
    id: 'field-report-check-items',
    title: 'Check every draft item',
    instruction: 'Review the entries below. Remove anything wrong and edit material requests before submitting; submitted items still remain private until the reviewer releases them.',
    targetSelector: '[data-sasha-target="field-report-items"]',
    advanceOn: 'manual',
  },
  {
    id: 'field-report-send',
    title: 'Submit it to the reviewer',
    instruction: 'When at least one item is ready, choose Submit for review. A successful submission completes this tour; the reviewer can then release or hold each item.',
    targetSelector: '[data-sasha-target="field-report-submit"]',
    advanceOn: 'action',
    action: 'field-report-submitted',
  },
];

const t = (name: string) => `[data-sasha-target="${name}"]`;
const tile = (label: string) => `[data-sasha-tile="${label}"]`;

/** Plays on the real pages inside the company's practice project. Sample records are saved there only. */
const practiceChangeOrderDemo: SashaGuideDefinition = {
  id: 'practice-change-order',
  roles: ['TC'],
  title: 'Complete a change order from start to approval',
  description: 'Watch Sasha create, price and send a sample change order on the real pages, inside your practice project.',
  completion: 'Sasha created a sample change order on the real pages, priced it at $3,250.00 and sent it. Summit Builders (sample) approved it, which a real General Contractor would do from their own account. Everything was saved in your practice project only, and no alerts were sent.',
  practice: true,
  steps: [
    {
      id: 'practice-order-new',
      title: 'Start a new order',
      instruction: 'This is your practice project. It uses the same pages as your real projects, with sample data only. Sasha chooses New to start a change order.',
      targetSelector: t('create-change-order'),
      route: (projectId) => projectId ? `/project/${projectId}/change-orders` : '/dashboard',
      advanceOn: 'manual',
      demoOps: [{ do: 'click', target: t('create-change-order') }],
    },
    {
      id: 'practice-order-method',
      title: 'Choose the step-by-step builder',
      instruction: 'You can describe the work in your own words or build it step by step. Sasha picks the step-by-step builder.',
      targetSelector: t('change-order-builder'),
      advanceOn: 'manual',
      demoOps: [{ do: 'click', target: t('change-order-builder') }],
    },
    {
      id: 'practice-order-where',
      title: 'Say where the work is',
      instruction: 'The builder starts with the location. Sasha picks the Main Floor, then goes on.',
      targetSelector: tile('Main Floor'),
      advanceOn: 'manual',
      demoOps: [{ do: 'click', target: tile('Main Floor') }, { do: 'click', target: t('builder-next') }],
    },
    {
      id: 'practice-order-part',
      title: 'Pick the part of the building',
      instruction: 'Only the parts that exist at that location are listed. Sasha picks Wall Framing.',
      targetSelector: tile('Wall Framing'),
      advanceOn: 'manual',
      demoOps: [{ do: 'click', target: tile('Wall Framing') }, { do: 'click', target: t('builder-next') }],
    },
    {
      id: 'practice-order-work',
      title: 'Describe the work',
      instruction: 'You can start from a common situation, pick single items, or write your own line. Sasha writes the owner’s request and adds it.',
      targetSelector: t('builder-custom-item'),
      advanceOn: 'manual',
      demoOps: [
        { do: 'type', target: t('builder-custom-item'), text: 'Widen the kitchen and dining room opening and install a new header' },
        { do: 'click', target: t('builder-custom-add') },
        { do: 'click', target: t('builder-next') },
      ],
    },
    {
      id: 'practice-order-cause',
      title: 'Say what caused the change',
      instruction: 'The cause decides whether this is a Change Order or a Work Order. The owner asked for an upgrade, so Sasha picks Owner Upgrade.',
      targetSelector: tile('Owner Upgrade'),
      advanceOn: 'manual',
      demoOps: [{ do: 'click', target: tile('Owner Upgrade') }, { do: 'click', target: t('builder-next') }],
    },
    {
      id: 'practice-order-pricing-type',
      title: 'Choose how it will be priced',
      instruction: 'Sasha picks Fixed Price: one agreed total before work starts. The approval chain below shows the order going to Summit Builders (sample), the General Contractor.',
      targetSelector: t('builder-pricing-fixed'),
      advanceOn: 'manual',
      demoOps: [{ do: 'click', target: t('builder-pricing-fixed') }, { do: 'click', target: t('builder-next') }],
    },
    {
      id: 'practice-order-create',
      title: 'Review and create the draft',
      instruction: 'The review shows the item, the pricing type and who approves. Sasha creates the draft. No price has been entered yet.',
      targetSelector: t('builder-create-draft'),
      advanceOn: 'manual',
      demoOps: [{ do: 'click', target: t('builder-create-draft') }, { do: 'waitFor', target: t('item-set-price') }],
    },
    {
      id: 'practice-order-price',
      title: 'Add the price',
      instruction: 'Pricing happens on the order page. Sasha opens the item, enters $3,250.00 as the agreed labor amount, saves it and closes the window.',
      targetSelector: t('item-set-price'),
      advanceOn: 'manual',
      demoOps: [
        { do: 'click', target: t('item-set-price') },
        { do: 'type', target: t('labor-flat-amount'), text: '3250' },
        { do: 'click', target: t('labor-save-entry') },
        { do: 'pause', ms: 2200 },
        { do: 'click', target: t('item-window-done') },
      ],
    },
    {
      id: 'practice-order-submit',
      title: 'Send it for approval',
      instruction: 'Sasha chooses Submit scope & price. The order leaves Draft and goes to the General Contractor for review.',
      targetSelector: t('order-submit'),
      advanceOn: 'manual',
      demoOps: [{ do: 'click', target: t('order-submit') }, { do: 'pause', ms: 2500 }],
    },
    {
      id: 'practice-order-approve',
      title: 'The General Contractor approves',
      instruction: 'On a real project the General Contractor reviews and approves from their own account. Here Summit Builders (sample) approves for you, so you can see what happens next.',
      targetSelector: t('order-actions'),
      advanceOn: 'manual',
      demoOps: [{ do: 'partner-approve-order' }, { do: 'pause', ms: 1500 }],
    },
    {
      id: 'practice-order-finished',
      title: 'Approved and added to the contract',
      instruction: 'The order is approved at $3,250.00 and the contract total has gone up by the same amount. It can now be completed and invoiced, all inside the practice project.',
      targetSelector: t('order-actions'),
      advanceOn: 'manual',
    },
  ],
};

export const SASHA_GUIDES: SashaGuideDefinition[] = [
  practiceChangeOrderDemo,
  {
    id: 'create-project',
    roles: ['GC', 'TC'],
    title: 'Create a new project',
    description: 'See where project setup begins and what information comes first.',
    completion: 'You’ve reached project setup. Add the real project details and review each step; Sasha did not enter or save anything.',
    steps: [
      {
        id: 'project-start',
        title: 'Start a new project',
        instruction: 'Choose New Project in the My Projects header on the dashboard. The setup wizard keeps project details, team, contracts and scope in one guided flow.',
        targetSelector: '[data-sasha-target="create-project"]',
        route: () => '/dashboard',
        advanceOn: 'click',
      },
      {
        id: 'project-basics',
        title: 'Begin with project basics',
        instruction: 'Enter the real name, address and optional start date. Continue through team, contract and scope questions, then review before creating the project.',
        targetSelector: '[data-sasha-target="project-basics"]',
        route: () => '/create-project',
        advanceOn: 'manual',
      },
    ],
  },
  {
    id: 'crew-first-day',
    roles: ['FC'],
    title: 'First day on site',
    description: 'Find your project and create your first Field Report.',
    completion: 'You’ve walked through the complete Field Report: update, items, exact materials, photos, final check, and reviewer handoff. Unreleased items stay private.',
    requiresProject: true,
    steps: fieldReportSteps,
  },
  {
    id: 'subcontractor-command-center',
    roles: ['TC'],
    title: 'Subcontractor command center',
    description: 'Learn the order workspace from scope through upstream review.',
    completion: 'You’ve reached the order builder. Add scope and routing first; labor, materials, equipment, and pricing stay on the order page.',
    requiresProject: true,
    steps: createOrderSteps,
  },
  {
    id: 'contractor-project-control',
    roles: ['GC'],
    title: 'Project control and approvals',
    description: 'See where work items enter the review and contract workflow.',
    completion: 'You’ve reached the order builder. Review status, pricing readiness, approvals, and billing from the same workspace.',
    requiresProject: true,
    steps: createOrderSteps,
  },
  {
    id: 'supplier-fulfillment',
    roles: ['SUPPLIER'],
    title: 'Pricing and fulfillment',
    description: 'Find project purchase orders and the line items awaiting your response.',
    completion: 'Open an order when you are ready to review quantities, save pricing, and follow its delivery status.',
    requiresProject: true,
    steps: [
      navStep('open-purchase-orders', 'purchase-orders', 'Open Purchase Orders', 'Open Purchase Orders to see requests addressed to your company and their fulfillment status.'),
      {
        id: 'open-purchase-order',
        title: 'Review an order',
        instruction: 'Open an order to review its lines. Saving pricing does not mark it Ordered; that remains a separate explicit action.',
        targetSelector: '[data-sasha-target="purchase-order-row"]',
        route: (projectId) => projectId ? `/project/${projectId}/purchase-orders` : '/dashboard',
        advanceOn: 'click',
      },
    ],
  },
  {
    id: 'create-work-item',
    roles: ['GC', 'TC', 'FC'],
    title: 'Create a Change Order or Work Order',
    description: 'Start with scope and routing, then price on the order page.',
    completion: 'You’re in the builder. Sasha will not submit or save anything for you.',
    requiresProject: true,
    steps: createOrderSteps,
  },
  {
    id: 'submit-field-report',
    roles: ['TC', 'FC'],
    title: 'Create a Field Report',
    description: 'Complete a draft with work, hours, materials and photos, then submit it for review.',
    completion: 'You’ve walked through the complete Field Report: update, items, exact materials, photos, final check, and reviewer handoff. Sasha did not submit the report for you.',
    requiresProject: true,
    steps: fieldReportSteps,
  },
  {
    id: 'review-crew-input',
    roles: ['TC'],
    title: 'Review Crew hours and actuals',
    description: 'Open an order and find its item-level crew review workspace.',
    completion: 'Open an item to approve or return crew entries. A rejection still requires a Crew-visible reason.',
    requiresProject: true,
    steps: [
      navStep('review-open-orders', 'change-orders', 'Find the order', 'Open Change Orders or Work Orders and choose the order with Crew input awaiting review.'),
      {
        id: 'review-open-order',
        title: 'Open the order',
        instruction: 'Open the order you need to review. Overall Crew approval stays internal and separate from upstream forwarding.',
        targetSelector: '[data-sasha-target="change-order-row"]',
        route: (projectId) => projectId ? `/project/${projectId}/change-orders` : '/dashboard',
        advanceOn: 'click',
        demoAutoNavigate: true,
      },
      {
        id: 'review-scope-labor',
        title: 'Open an item',
        instruction: 'In the scope items, open an item to review its hours and actuals. Each item keeps its own labor pricing method and completion action.',
        targetSelector: '[data-sasha-target="scope-labor"]',
        advanceOn: 'manual',
      },
    ],
  },
  {
    id: 'create-purchase-order',
    roles: ['GC', 'TC'],
    title: 'Order materials',
    description: 'Open the purchase-order builder and choose exact supplier products.',
    completion: 'You’re in the purchase-order builder. Product selection, pricing, sending, and Ordered status remain under your control.',
    requiresProject: true,
    steps: [
      navStep('purchase-open-orders', 'purchase-orders', 'Open Purchase Orders', 'Open Purchase Orders to manage material requests and supplier fulfillment.'),
      {
        id: 'purchase-create',
        title: 'Start a purchase order',
        instruction: 'Choose Create PO. Use the guided picker for explicit products and quantities; Sasha never guesses specifications.',
        targetSelector: '[data-sasha-target="create-purchase-order"]',
        route: (projectId) => projectId ? `/project/${projectId}/purchase-orders` : '/dashboard',
        advanceOn: 'click',
      },
    ],
  },
  {
    id: 'create-invoice',
    roles: ['TC', 'FC'],
    title: 'Create an invoice',
    description: 'Find the normal billing entry point without bypassing eligibility rules.',
    completion: 'You’ve found the billing action. Available balances and approval rules still determine what can be invoiced.',
    requiresProject: true,
    steps: [
      navStep('invoice-open-orders', 'invoices', 'Open Invoices', 'Open Invoices to review billing status and amounts in your company’s direction.'),
      {
        id: 'invoice-create',
        title: 'Start billing',
        instruction: 'Choose the available invoice action. The builder will show eligible work and remaining balances before anything is created.',
        targetSelector: '[data-sasha-target="create-invoice"]',
        route: (projectId) => projectId ? `/project/${projectId}/invoices` : '/dashboard',
        advanceOn: 'click',
      },
    ],
  },
  {
    id: 'supplier-catalog',
    roles: ['SUPPLIER'],
    title: 'Update your catalog',
    description: 'Find catalog management and the controls for products and pricing.',
    completion: 'You’ve found catalog management. Imports and product changes still require your confirmation.',
    steps: [
      {
        id: 'catalog-open',
        title: 'Open Catalog Management',
        instruction: 'Open Catalog Management to maintain the products and pricing used by guided material selection.',
        targetSelector: '[data-sasha-target="supplier-catalog"]',
        route: () => '/dashboard',
        advanceOn: 'click',
      },
      {
        id: 'catalog-add',
        title: 'Add or import products',
        instruction: 'Use Add Product for one item or Import for a reviewed file. You confirm every change before it is applied.',
        targetSelector: '[data-sasha-target="supplier-add-product"]',
        route: () => '/supplier/inventory',
        advanceOn: 'manual',
      },
    ],
  },
  {
    id: 'price-order-items',
    roles: ['TC', 'FC'],
    title: 'Price items on an order',
    description: 'Choose Use crew hours or Set manually on each item, then log its hours and actuals.',
    completion: 'Each item keeps its own pricing method, hours, actuals and Mark item completed action. Nothing was saved by this tour.',
    requiresProject: true,
    steps: [
      navStep('price-open-orders', 'change-orders', 'Find the order', 'Open Change Orders or Work Orders to see the orders you can price.'),
      {
        id: 'price-open-order',
        title: 'Open an order',
        instruction: 'Open the order you want to price. Pricing happens here, not in the creation wizard.',
        targetSelector: '[data-sasha-target="change-order-row"]',
        route: (projectId) => projectId ? `/project/${projectId}/change-orders` : '/dashboard',
        advanceOn: 'click',
        demoAutoNavigate: true,
      },
      {
        id: 'price-scope-items',
        title: 'Set each item’s method',
        instruction: 'In the scope items, open an item and choose Use crew hours or Set manually. This is separate from the order’s Fixed, T&M or Not to exceed label.',
        explanation: 'Different items can use different methods, each with its own hours and actuals log.',
        targetSelector: '[data-sasha-target="scope-labor"]',
        advanceOn: 'manual',
      },
    ],
  },
  {
    id: 'order-documents-approval',
    roles: ['GC', 'TC'],
    title: 'PDFs, proposals and outside approval',
    description: 'Find the order header actions for PDF, proposal, invoicing and owner sign-off.',
    completion: 'You’ve found the order actions. Outside approval sends a secure link; the recipient does not need an account.',
    requiresProject: true,
    steps: [
      navStep('docs-open-orders', 'change-orders', 'Find the order', 'Open Change Orders or Work Orders.'),
      {
        id: 'docs-open-order',
        title: 'Open an order',
        instruction: 'Open the order you want to share or send for sign-off.',
        targetSelector: '[data-sasha-target="change-order-row"]',
        route: (projectId) => projectId ? `/project/${projectId}/change-orders` : '/dashboard',
        advanceOn: 'click',
        demoAutoNavigate: true,
      },
      {
        id: 'docs-actions',
        title: 'Use the order actions',
        instruction: 'Download a PDF, create a proposal, start an invoice, or send for Outside approval from this panel. Each action asks before sending anything.',
        targetSelector: '[data-sasha-target="order-actions"]',
        advanceOn: 'manual',
      },
    ],
  },
  {
    id: 'track-supplier-orders',
    roles: ['SUPPLIER'],
    title: 'Fulfill a purchase order',
    description: 'Open a project’s purchase orders and review what needs pricing or delivery.',
    completion: 'Save pricing first; mark the order Ordered only when you actually confirm it.',
    requiresProject: true,
    steps: [
      navStep('supplier-open-pos', 'purchase-orders', 'Open Orders', 'Open Orders to see purchase orders sent to your company.'),
      {
        id: 'supplier-open-po',
        title: 'Open a purchase order',
        instruction: 'Open an order to review products and quantities, add your pricing, and update its delivery status.',
        targetSelector: '[data-sasha-target="purchase-order-row"]',
        route: (projectId) => projectId ? `/project/${projectId}/purchase-orders` : '/dashboard',
        advanceOn: 'manual',
      },
    ],
  },
];

export function guidesForRole(role: SashaGuideRole | null): SashaGuideDefinition[] {
  return role ? SASHA_GUIDES.filter((guide) => !guide.practice && guide.roles.includes(role)) : [];
}

/** Standard demos only point and navigate on the person's own pages. Practice demos act only inside the practice project. */
export function demosForRole(role: SashaGuideRole | null): SashaGuideDefinition[] {
  if (!role) return [];
  return SASHA_GUIDES.filter((guide) =>
    guide.roles.includes(role) &&
    guide.steps.every((step) => step.advanceOn !== 'action') &&
    (guide.practice || guide.steps.every((step) => !step.demoOps?.length)),
  );
}

export function resolveGuideSteps(guide: SashaGuideDefinition, projectId: string | null): SashaGuideStep[] {
  return guide.requiresProject && !projectId ? [selectProjectStep, ...guide.steps] : guide.steps;
}
