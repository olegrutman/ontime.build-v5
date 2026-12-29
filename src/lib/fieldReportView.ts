// The Field Reports register and report page rules, shared by the website's screens and the phone's routes
// so both show the same reports, statuses, counts and next steps. No price or labor rate is read here.

export type FieldItemKind = 'progress' | 'material' | 'extra_work' | 'blocker' | 'hours';

export const FIELD_KIND_LABEL: Record<FieldItemKind, string> = {
  progress: 'Progress', material: 'Material needed', extra_work: 'Extra work', blocker: 'Blocking problem', hours: 'Hours',
};

export const FIELD_ITEM_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft', crew_confirmed: 'Awaiting review', reviewed: 'Reviewed', released: 'Released', held: 'Held', converted: 'Turned into order',
};

const REPORT_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft', submitted: 'Awaiting review', crew_confirmed: 'Awaiting review', reviewed: 'Reviewed', released: 'Released',
};

export const FIELD_REPORT_FILTERS = ['All reports', 'Draft', 'Awaiting review', 'Released', 'Reviewed'] as const;

/** The kinds a person adds by hand; materials go through the catalog picker instead. */
export const FIELD_MANUAL_KINDS = (Object.keys(FIELD_KIND_LABEL) as FieldItemKind[]).filter((kind) => kind !== 'material');

export interface RegisterReport {
  id: string;
  crew_org_id: string;
  reviewer_org_id: string;
  report_date: string;
  status: string;
  [key: string]: unknown;
}

export interface RegisterItem {
  id: string;
  report_id: string;
  crew_org_id: string;
  reviewer_org_id: string;
  kind: string;
  description: string;
  status: string;
  quantity?: number | string | null | undefined;
  unit?: string | null | undefined;
  location?: string | null | undefined;
  created_at: string;
  released_at?: string | null | undefined;
  [key: string]: unknown;
}

const releasedItem = (status: string) => status === 'released' || status === 'converted';

/** A report's own companies see its whole workflow; every other company sees released items only. */
export function isFieldReportParty(report: { crew_org_id: string; reviewer_org_id: string }, orgIds: string[]) {
  return orgIds.includes(report.crew_org_id) || orgIds.includes(report.reviewer_org_id);
}

/** The register a company may see: its own reports in full, and other companies' released items under a minimal header. */
export function buildFieldRegister<R extends RegisterReport, I extends RegisterItem>(headers: R[], sourceItems: I[], orgIds: string[]) {
  const own = (report: RegisterReport) => isFieldReportParty(report, orgIds);
  const items = sourceItems.filter((item) => headers.some((report) => report.id === item.report_id && own(report)) || releasedItem(item.status));
  const reports: RegisterReport[] = headers.filter((report) => own(report) || items.some((item) => item.report_id === report.id));
  for (const item of items) {
    if (!reports.some((report) => report.id === item.report_id)) {
      reports.push({ id: item.report_id, crew_org_id: item.crew_org_id, reviewer_org_id: item.reviewer_org_id, report_date: (item.released_at || item.created_at).slice(0, 10), status: 'released' });
    }
  }
  reports.sort((a, b) => b.report_date.localeCompare(a.report_date) || b.id.localeCompare(a.id));
  return { reports, items };
}

/** The status mark a company reads: only the report's own companies see drafts and reviews in progress. */
export function fieldReportStatus(report: RegisterReport, orgIds: string[]) {
  return !isFieldReportParty(report, orgIds) ? 'Released' : REPORT_STATUS_LABEL[report.status] || 'Reviewed';
}

export function fieldReportHours(entries: Array<{ kind: string; quantity?: number | string | null | undefined }>) {
  return entries.filter((item) => item.kind === 'hours').reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
}

/** A report card's headline: its first progress line, else its first item. */
export function fieldReportTitle(entries: Array<{ kind: string; description: string }>) {
  return entries.find((item) => item.kind === 'progress')?.description || entries[0]?.description || 'Field report';
}

export function fieldReportNeedsReview(report: RegisterReport, entries: Array<{ status: string }>, orgIds: string[]) {
  return orgIds.includes(report.reviewer_org_id) && entries.some((item) => item.status === 'crew_confirmed');
}

export function isOwnFieldDraft(report: RegisterReport, crewIds: string[]) {
  return report.status === 'draft' && crewIds.includes(report.crew_org_id);
}

/** What the card's button says for this company. */
export function fieldReportOpenLabel(report: RegisterReport, entries: Array<{ status: string }>, orgIds: string[], crewIds: string[]) {
  return isOwnFieldDraft(report, crewIds) ? 'Continue report' : fieldReportNeedsReview(report, entries, orgIds) ? 'Review report' : 'Open report';
}

/** The four figures above the register, for the viewer's own calendar day. */
export function fieldRegisterTiles(reports: RegisterReport[], items: RegisterItem[], orgIds: string[], today: string) {
  const todayIds = new Set(reports.filter((report) => report.report_date === today).map((report) => report.id));
  const todayItems = items.filter((item) => todayIds.has(item.report_id));
  const pending = reports.filter((report) => fieldReportNeedsReview(report, items.filter((item) => item.report_id === report.id), orgIds));
  return {
    reportsToday: todayIds.size,
    hoursToday: fieldReportHours(todayItems),
    releasedToday: todayItems.filter((item) => releasedItem(item.status)).length,
    pending,
  };
}

/** The three lanes of a submitted report's review board. */
export function fieldReportColumns<I extends { status: string }>(items: I[]) {
  return [
    { id: 'pending', title: 'Awaiting review', description: 'Needs a release or hold decision', items: items.filter((item) => item.status === 'crew_confirmed') },
    { id: 'released', title: 'Released', description: 'Visible to the project', items: items.filter((item) => item.status === 'released') },
    { id: 'closed', title: 'Held or ordered', description: 'Held back or turned into an order', items: items.filter((item) => ['held', 'converted', 'reviewed'].includes(item.status)) },
  ];
}

/** The four figures in a report's header. */
export function fieldReportStats(items: Array<{ kind: string; status: string; quantity?: number | string | null | undefined }>, photoCount: number) {
  const pending = items.filter((item) => item.status === 'crew_confirmed').length;
  const blockers = items.filter((item) => item.kind === 'blocker').length;
  return [
    { value: String(items.length), label: items.length === 1 ? 'field item' : 'field items' },
    { value: `${fieldReportHours(items)} h`, label: 'reported' },
    { value: String(photoCount), label: photoCount === 1 ? 'photo' : 'photos' },
    { value: String(pending || blockers), label: pending ? 'awaiting review' : blockers === 1 ? 'blocking problem' : 'blocking problems' },
  ];
}

/** Where and how much, on one line; progress never shows a quantity. */
interface MaterialPacking { unit_mode?: string | undefined; bundle_count?: number | undefined; bundle_name?: string | undefined; length_ft?: number | undefined; computed_lf?: number | undefined; is_engineered?: boolean | undefined }

/** How much of an exact catalog product: pieces and length for engineered lumber, whole packages, or plain units. */
export function fieldMaterialAmount(quantity: number, unit: string, packing: MaterialPacking | null | undefined): string {
  if (packing?.is_engineered && packing.length_ft) return `${quantity} pcs × ${packing.length_ft} ft = ${packing.computed_lf ?? quantity * packing.length_ft} LF`;
  if (packing?.unit_mode === 'BUNDLE' && (packing.bundle_count ?? 0) > 0) {
    return `${quantity / packing.bundle_count!} × ${packing.bundle_name || 'package'} (${packing.bundle_count} ${unit}) · ${quantity} ${unit}`;
  }
  return `${quantity} ${unit}`.trim();
}

export function fieldItemMeta(item: { kind: string; location?: string | null | undefined; quantity?: number | string | null | undefined; unit?: string | null | undefined; material_context?: MaterialPacking | null | undefined }) {
  const amount = item.quantity == null || item.kind === 'progress' ? '' : item.kind === 'material' ? fieldMaterialAmount(Number(item.quantity), item.unit || '', item.material_context) : `${item.quantity} ${item.unit || ''}`.trim();
  return [item.location, amount].filter(Boolean).join(' · ') || null;
}

export function fieldReportNumber(id: string) {
  return `FR-${id.slice(0, 8).toUpperCase()}`;
}

export function fieldReportPrivacyNote(privateParty: boolean) {
  return privateParty ? 'Unreleased items stay private to the reporting and reviewing companies.' : 'Only released field updates are visible to your company.';
}
