# Project architecture rules
- Project-card reviews use saved parties, not lifecycle alone, to avoid false tasks.
- SMS requests send Twilio's MessagingServiceSid, never From alone, so campaign routing is explicit.
- Public SMS consent is a no-login form that saves name, number, time and the exact disclosure text/version through the anon-callable record_sms_consent RPC (sms_consents has no anon table access and one row per number and version); the form never sends a text itself, because anonymous sending invites SMS pumping.
- Linked RFI banners and submission guards share the saved RFI status and refresh after answers; RFI-unblocked alerts use current notification fields and accepted company participants, because keeping an RFI link must not keep an answered order blocked.
- Pricing-entry progress is informational and separate from hourly billing; use saved completion evidence and show unknown progress as unrecorded rather than infer it from billed amounts.
- Project navigation uses the same lg threshold for fixed sidebar visibility and content offsets; CO/WO financial panels stack below xl and dense pricing columns begin at 2xl, because tablet widths cannot fit desktop navigation and both ledgers safely.
- CO/WO procurement responsibility uses a narrow authenticated party-checked RPC across non-withdrawn states; saves refresh responsibility-aware financial queries and preserve approved prices, because procurement reassignment must not silently bypass review or fail under row policies.
- CO/WO description edits synchronize a sole creator-owned scope item and its header atomically through update_co_description; multi-item edits rebuild the aggregate summary without overwriting distinct items or another company's scope, preserving pricing and approval state.
- Subcontractor pending invoice KPI amounts, counts and breakdowns derive from the same full organization-directional invoice set, independent of recent activity limits; this prevents receivables and payables from mixing without changing other ledger totals.
- Invoice KPI sources union by invoice identity before summing; paid drilldowns use full directional records, and portfolio material commitments sum per-project maxima, preventing cross-link duplicates and cross-project offsets.
- CO detail labor costs deduplicate imported crew obligations by source-entry IDs rather than pricing toggles, preserving manual and unimported costs independently of billing mode.
- Operational dashboard KPI documents use complete scoped source sets separate from recent activity; CO forecasts use shared party-resolved revenue/cost aggregation, and cash balance labels exclude unbilled work, so totals reconcile without implying accrual profit.
- Auth hydration is identity-scoped and coalesced; same-user sign-in/token events never toggle route loading or refetch roles, because background session maintenance must preserve screen state.
- Home-screen metadata stays manifest-only; the same-path /sw.js kill-switch removes old Workbox shell caches for one release, leaving /push/sw.js untouched, because automatic shell activation previously forced reloads.
- Realtime bursts coalesce refreshes without changing mounted invoice/PO keys; overview financial queries run only on Overview and sidebar counts reuse organization-scoped cache, because navigation and edits must not reset forms or repeat unrelated work.
- Invoice creation preserves full source order references through shared numbering helpers and saved line descriptions; issued invoices are not renumbered, preserving document traceability and billing history.
- CO/WO crew reviews use agreement submission baselines and atomic batches; immutable accepted snapshots persist, and only matching scope/procurement corrections reconcile, preserving unrelated changes and upstream approvals.
- Approval-audit reminders use unique notification event keys and separate price drift, missing snapshots, submission, and closeout; drift stays private to the submitting company until an explicit revision is submitted.
- Approved-price revisions are immutable party-scoped records decided through authenticated RPCs; acceptance atomically applies only the price delta to the governing contract, while pending/rejected revisions preserve the original approval.
- Accepted price revisions apply their CO and contract delta through a protected revision trigger, so authorized approvals remain atomic without bypassing creator-only direct-edit guards.
- CO/WO sidebar labor totals present current viewer-role billable rows separately from frozen upstream pricing, so extra scope remains visible without expanding approval or revenue.
- Crew-base submission snapshots sum saved organization-owned billable labor once, including manual scope; invoice itemization preserves source-entry IDs and rejects approval mismatches rather than silently dropping work or expanding approved prices.
- PO Guided Workspace presentation is opt-in on the shared SmartPicker and reuses the existing funnel/quantity logic; the PO wizard owns supplier and order controls so change-order material pickers retain their context and behavior.

- CO/WO pricing readiness is viewer-scoped; completion needs priced active items/procurement, and complete_co_order atomically finishes the order and unfinished items without approval or billing.

- Crew-base billable rows and mirrored costs carry explicit provenance; switching the order-wide base off clears only these rows atomically, preserving manual entries and upstream submission freezes.

- Project Info derives headline revenue from the viewer's own earning contracts, never the sum of revenue and downstream costs; shared details and contract edits use their respective user-level creator identities.

- Crew Tracker posts spending once into actual_cost_entries and stores reusable workers separately; this keeps project financials on one ledger without counting labor twice.
- Hired crew tasks keep pricing/progress apart from daily workers; draws lock the task and post only actual payments to the private ledger, since completed work isn't paid payroll.
- Crew project budgets are organization-private and separate from upstream contracts; overview actual costs count ledger spending once, while forecasts use the greater of budget and actual in each expense category.

- Shared primitives keep fixed controls non-shrinking and wrap text on phones, because per-page overflow fixes drift.- Run `scripts/mobile-audit/mobile_audit.py` (320/394px) after layout changes; phones keep a 12px text floor via index.css (landing-root excluded).
- Keep the public landing experience isolated from the signed-in Command Center design system, because marketing typography and storytelling must not alter operational screens.
- Resolve proposal parties through the authorized proposal_parties RPC and persist the contractual recipient; PDF exports must validate issuer-scoped RLS before rendering, because downstream agreements and private costs must not leak across companies.

- Operational KPI cards use shared KpiCard; adapters preserve values, basis, privacy and drilldowns, while connected pipelines and document money bars retain their specialized layouts. This keeps presentation uniform without changing ledger math.

- Supplier KPI calculations use shared supplierMetrics status, tax and PO-scoped coverage helpers; estimate totals and PO totals are already tax-inclusive, while estimate lines require their source estimate tax, preventing quote commitments, duplicate tax and cross-order offsets.
- Master-catalog replacements upsert by supplier and stable Ontime SKU and retire missing products; base ordering units and reference-price units remain separate, with unvalidated package conversions stored only as metadata, to preserve historical links and prevent pack prices from becoming each prices.
- PO catalog funnels query only active rows for the selected supplier, and package counts multiply documented base-unit quantities; ambiguous or nested package evidence stays metadata to prevent empty selections and incorrect order units.
- Hardware guidance derives family/application/size from explicit catalog text in a shared pure classifier, paginates the supplier's active candidates, and retains unclassified products; this avoids invented fit specifications and truncated hardware selections.
- Framing lumber type is the first field in the shared structured catalog funnel; display labels never replace stored filter values, preserving supplier-specific choices and scoped results.
- Remodel/T&M projects get $0 GC↔Sub and Sub↔Crew contracts auto-created by ensure_tm_project_contracts (on participant accept / WO status change), because work-order approval and invoicing both require a contract between the two companies.
- WO progress billing derives billed-to-date from invoice lines tagged with source_co_id/source_entry_ids (never stored on the WO); approved WOs bill incrementally, and deleting an invoice releases its entries through the line cascade.
- Platform-staff account emails (reset, welcome, email/access change) are sent by the separate platform-account-notify function after the support action succeeds, because the support-action function's source is not in this project; a failed email never undoes the action.
- The GC's owner price is read only through resolveOwnerPrice and written only through setOwnerPrice, which keeps owner_contract_value and contract_sum on the Owner → General Contractor row in sync and creates that row when absent; this keeps the overview, dashboard and SOV on one revenue baseline.
- Upstream invoice review splits rejected lines into a REJECTED invoice via approve_invoice_with_line_rejections, so approved work keeps flowing.
- Signed-in screens use semantic state/destructive/type tokens instead of raw palette colors, h1/h2 default to the condensed heading face, and KPI values use the mono number face; light text on dark surfaces uses white opacity, because per-page colors and fonts drifted from the Command Center design.
- Remodel/T&M setup stores the material default on the creator's project_participants row; ensure_tm_project_contracts copies it onto auto-created work-order contracts, because those contracts are created later at invite acceptance.
- Multi-item CO/WO review persists protected per-line decisions and a final approved_amount; parent finalization, contract deltas, SOVs and invoice paths must exclude rejected scope because whole-order status alone cannot represent partial approval.

- Field reports: no prices, status via RPCs; others see released items (Sub is the firewall).
- Correction flags auto-clear once billing matches approval; WO draft invoices edit in place, releasing only their own lines.
- T&M/NTE accrue tickets unflagged; close-out blocks entries. Type changes: change_co_pricing_type RPC.
- Dashboard accounting tabs show only the company's sent/received records, keep existing price privacy, and export exactly the filtered rows.
- Native auth session mirrors to Preferences, restored pre-client; phone web views wipe localStorage.
- Company-wide CO/WO alerts route to project_participants.lead_pm_user_id via a notifications insert trigger, so all channels follow one rule.
- Crew invoice values use only the viewer's list_billable_change_orders balance; a line trigger rejects prices above it, preventing upstream-price billing.
- Estimate-pack product reads use the shared catalog filter translator while retaining supplier and estimate-ID constraints, because missing-spec choices represent null/empty fields, not literal catalog values.
- Field Report requests use send_field_report_request_rules; delivery requires current enabled company/job setup, with no legacy default, so missing setup cannot send email or SMS.
- Alert texts require an sms_consents row matching the recipient's normalized profile phone plus notify_sms/category opt-ins; send-notification-email enforces this before notification_sms_log claims and Twilio sending, so saved numbers alone never subscribe anyone and SMS failures never block email.
- SMS consent surfaces share SmsConsentForm; pop-up visibility: sms_opt_in_prompt_state + shouldShowSmsPrompt, so consent capture cannot drift.
- Stack: TanStack Start; see src/AGENTS.md.
- Phone photos go through a typed operation as shrunk base64 JPEG and the server writes storage with the caller's own access, never a direct phone upload; camera modules load optionally and the picker plugin keeps the microphone off until a feature records sound.

