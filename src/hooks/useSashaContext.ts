import { useLocation } from '@/lib/router-compat';
import { useDemo } from '@/contexts/DemoContext';

export function useSashaContext(): string {
  const location = useLocation();
  const { isDemoMode, demoRole, demoProjectId } = useDemo();
  const path = location.pathname;
  const params = new URLSearchParams(location.search);
  const tab = params.get('tab');

  // Global style directive — keep every reply skimmable.
  let context =
    'STYLE: Reply in plain text only. No markdown, no asterisks, no bold, no italics, no headings. ' +
    'Answer in 1–3 short sentences. If you must list items, use short lines starting with "• " (max 4 items). ' +
    'Be direct and skip filler. ';


  // Demo mode context
  if (isDemoMode) {
    const roleLabels: Record<string, string> = {
      GC: 'General Contractor Project Manager',
      TC: 'Subcontractor Project Manager',
      FC: 'Crew member',
      SUPPLIER: 'Material Supplier',
    };
    context = `[DEMO MODE] The user is exploring Ontime.Build as a ${roleLabels[demoRole || ''] || demoRole}. `;
    if (demoProjectId) context += `Viewing demo project ID: ${demoProjectId}. `;
  }

  if (path === '/dashboard') return context + 'Dashboard — Shows: list of projects with status badges, quick stats (active projects, pending items), financial snapshot tiles, needs-attention panel highlighting urgent items, reminders tile, and a "New Project" button in the My Projects header. Users can click any project to open it.';
  if (path === '/demo') return context + 'Demo role selection page — Shows: role cards for General Contractor, Subcontractor, Crew, and Supplier. Users pick a role to explore a demo project from that perspective.';
  if (path.startsWith('/project/') && path.endsWith('/edit')) return context + 'Edit Project page — Shows: editable project details like name, address, type, and status. Users can update project information and save changes.';
  if (path.startsWith('/projects/') && path.endsWith('/scope')) return context + 'Edit Project Scope page — Shows: structures and levels defined for the project. Users can add, remove, or rename structures (e.g. Building A, Building B) and levels (e.g. Level 1, Level 2).';

  // Individual Change Order detail
  if (path.match(/\/project\/[^/]+\/change-orders\/[^/]+/)) return context + 'Change Order Detail — Each company sees its own agreement. Original crew pricing is not a correction of the subcontractor’s upstream approval. The crew sends saved pricing with Send pricing to [hiring company], beside the unsent status or inside an item; it sends the entire order. The hiring company chooses Accept or Reject for each pending entry, gives reasons for rejections, then saves everything once with Confirm decisions. Later changed pricing uses the same review for a new submitted version, not a second general crew approval. Previously accepted versions stay in Review history. A matching correction is reconciled with that review; unrelated scope or procurement changes and other agreements stay separate. Handoff states distinguish not sent, awaiting review, accepted, partially accepted and returned. Completion and invoice approval are separate from pricing review. Sending crew pricing never changes upstream approval.';

  if (path.startsWith('/project/')) {
    if (tab === 'change-orders') return context + 'Project Change Orders tab — Shows: list of Change Orders with status badges (Draft, Shared, Submitted, Approved, Contracted, Completed), CO number, title, pricing type, and total amount. Users can create new COs, filter by status, and click into any CO to see line-item details, collaborator pricing, and approval workflows. COs flow through role-based pricing chains (general contractor → subcontractor → crew).';
    if (tab === 'work-orders') return context + 'Project Change Orders tab — Redirects to Change Orders. Work orders have been replaced by Change Orders.';
    if (tab === 'purchase-orders') return context + 'Project Purchase Orders tab — Shows: PO cards with PO number, supplier name, status badge, and total amount. Users can create new POs, filter by status, and click into any PO to see line-item details and pricing. POs can be sent to suppliers, approved by GCs, and tracked through delivery.';
    if (tab === 'invoices') return context + 'Project Invoices tab — Shows: invoice cards with invoice number, billing period, status (Draft, Submitted, Approved, Paid), subtotal, retainage, and total amount. Users can create new invoices from the Schedule of Values or from a PO. Invoices flow upstream: crew → subcontractor → general contractor.';
    if (tab === 'sov') return context + 'Project Schedule of Values (SOV) tab — Shows: SOV line items with scheduled values, billed-to-date amounts, and remaining balances. A progress bar shows overall billing progress. Users can edit SOV items, lock the SOV for billing, and create invoices from them.';
    if (tab === 'rfis') return context + 'Project RFIs tab — Shows: list of Requests for Information with priority badges (Low, Medium, High, Critical), status (Open, Answered, Closed), subject, and assigned responder. Users can create new RFIs or click into existing ones.';
    if (tab === 'financials') return context + 'Project Financials tab — Shows: budget overview with contract value, total billed, total paid, retainage held, and remaining balance. Financial health charts show billing trends over time. Includes receivables vs payables breakdown for TCs, and profit position analysis.';
    if (tab === 'team') return context + 'Project Team tab — Shows: list of team members with their organization, role, and permissions. Users can add new team members, manage existing member roles, designate suppliers, and configure material responsibility settings.';
    if (tab === 'schedule') return context + 'Project Schedule tab — Shows: project milestones and timeline with task tracking, due dates, and completion status. Users can add milestones, update progress, and track critical path items.';
    if (tab === 'daily-reports' || tab === 'daily-log') return context + 'Project Field Reports section — one place for all field reporting, with two views. Company reports: each company records its work, hours, photos, material needs and blockers once and submits for review; the hiring company reviews and decides what to release. Daily summary: a dated overview of the reports the viewer may see, where site-wide weather, safety, deliveries, delays, photos and notes are added without re-entering any report. There is no separate Daily Log.';
    if (tab === 'scope') return context + 'Project Scope tab — Shows: contract scope details including included/excluded work categories, scope selections with details, and custom exclusions. Users can review what work is included in the contract scope.';
    if (tab === 'setup') return context + 'Project Setup tab — Shows: step-by-step project configuration wizard with phases: Project Details (name, type, address), Scope (structures, levels, scope of work), Contracts (contract sums, retainage, team relationships), SOV (schedule of values with line items), and Team (invite members). Each phase has a completion indicator.';
    return context + 'Project Overview — Shows: attention banner (items needing action like pending invoices or POs), financial signal cards (contract value, billed, retainage, materials), profit position analysis, operational summary (Change Orders, POs, Invoices counts with status breakdown), team members list, contracts section showing upstream/downstream relationships, budget tracking for labor, readiness checklist (for setup projects), and project scope summary.';
  }

  if (path === '/purchase-orders') return context + 'All Purchase Orders list — Shows: all POs across all projects with status filters and search. Each card shows PO number, supplier, project, status, and total amount.';
  if (path === '/orders') return context + 'Material Orders list — Shows: material orders linked to Change Orders, with order number, supplier, status, and item count. Users can track order progress from draft through delivery.';
  if (path === '/estimates') return context + 'Supplier Estimates list — Shows: estimates from suppliers with line items, pack groupings, and catalog matching status. Users can review and approve supplier estimates.';
  if (path === '/partners') return context + 'Partner Directory — Shows: two tabs: Organizations (companies you work with) and People (individual contacts). Users can search, view details, and manage business relationships.';
  if (path === '/catalog') return context + 'Product Catalog — Shows: searchable catalog of materials and products with categories, specifications, and supplier SKUs. Users can browse, search, and filter items.';
  if (path === '/create-project') return context + 'Create New Project wizard — Shows: step-by-step project setup with Basics (name, type, address), Scope (structures, levels), Contracts, Team (invite members), and Review steps.';
  if (path === '/profile') return context + 'User Profile settings — Shows: user name, email, phone, organization details, and account settings. Users can update their personal information.';
  if (path === '/settings') return context + 'App Settings page — Shows: application preferences, notification settings, and account configuration options.';
  if (path === '/supplier/inventory') return context + 'Supplier Inventory management — Shows: list of products in the supplier catalog with SKU, description, category, and pricing. Suppliers can add, edit, or remove products.';
  if (path === '/supplier/estimates') return context + 'Supplier Project Estimates — Shows: estimates the supplier has created or received for specific projects, with line items and pricing details.';
  if (path === '/reminders') return context + 'Reminders page — Shows: list of reminders with due dates, descriptions, and completion status. Users can add new reminders or mark existing ones complete.';
  if (path === '/financials') return context + 'Financials overview — Shows: financial summary across all projects with total contract values, billed amounts, outstanding balances, receivables and payables breakdown, and profit tracking.';
  if (path === '/rfis') return context + 'All RFIs list — Shows: all Requests for Information across projects with priority, status, and assignment details.';
  if (path === '/change-orders') return context + 'All Change Orders list — Shows: all Change Orders across projects with status, CO number, title, pricing type, and amounts. Users can filter and search across all projects.';
  if (path.startsWith('/org/team')) return context + 'Organization Team Management — Shows: list of organization members with roles and permissions. Admins can invite new members, update roles, and manage member permissions for creating POs, RFIs, work orders, approving invoices, and viewing financials.';

  return context + 'the Ontime.Build application';
}
