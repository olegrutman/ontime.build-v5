import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import {
  FIELD_PHOTO_TYPES,
  fieldDecisionProblem,
  fieldItemProblem,
  fieldMaterialProblem,
  fieldMaterialRequest,
  fieldPhotoProblem,
  fieldSortProblem,
  fieldSubmitBlocker,
  fieldVoiceNoteExtension,
  fieldVoiceNoteProblem,
  type FieldItemConverted,
  type FieldItemDecisionInput,
  type FieldItemReceiptInput,
  type FieldMaterialUpdateInput,
  type FieldReportMaterialInput,
  type FieldReportDetail,
  type FieldReportItem,
  type FieldReportItemInput,
  type FieldReportPhotoInput,
  type FieldReportVoiceNoteInput,
  type FieldReportSorted,
  type ProjectFieldReports,
} from "@/lib/api-schemas/field-reports";
import { deleteFieldReportDraftWith } from "@/lib/fieldReportDelete.server";
import type { PurchaseOrderCatalog, PurchaseOrderCatalogInput } from "@/lib/api-schemas/purchase-order-create";
import {
  canConfirmFieldDelivery,
  confirmFieldDeliveryWith,
  conversionFor,
  createMaterialOrderFromItemWith,
  createWorkOrderFromItemWith,
  fieldConversionLabel,
  fieldConversionMessage,
  fieldMaterialOrderStatusWith,
  fieldReceiptProblem,
} from "@/lib/fieldItemConversionData";
import { fieldMaterialOrderStatusLabel, fieldMaterialSelection, isStructuredMaterialItem } from "@/lib/fieldMaterialRequests";
import { trimRequestFromMaterialContext } from "@/lib/trimMaterial";
import { addFieldItemWith, loadFieldReportRegister, sortFieldReportWith, sortedFieldItemsMessage, startFieldReportWith } from "@/lib/fieldReportsData";
import {
  FIELD_ITEM_STATUS_LABEL,
  FIELD_KIND_LABEL,
  FIELD_MANUAL_KINDS,
  FIELD_REPORT_FILTERS,
  fieldItemMeta,
  fieldRegisterTiles,
  fieldReportColumns,
  fieldReportNeedsReview,
  fieldReportHours,
  fieldReportNumber,
  fieldReportOpenLabel,
  fieldReportPrivacyNote,
  fieldReportStats,
  fieldReportStatus,
  fieldReportTitle,
  isFieldReportParty,
  isOwnFieldDraft,
  type FieldItemKind,
} from "@/lib/fieldReportView";
import { refusal } from "@/lib/phone-orders.server";
import { PRODUCT_COLUMNS, browseCatalog } from "@/lib/phone-po-create.server";
import { productPackaging, quantityLineItem } from "@/lib/poQuantity";
import { loadPoWizardSuppliers } from "@/lib/poWizardData";
import type { CatalogProduct } from "@/types/poWizardV2";
import { adminClient, supabaseServiceKey, supabaseUrl } from "@/lib/supabase.server";

type Db = SupabaseClient<Database>;
type Detail = z.input<typeof FieldReportDetail>;
type Item = z.input<typeof FieldReportItem>;
// Field Report rows as the shared register reads them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

/** Every company the person belongs to, and those that can report from the field (Subcontractor and Crew), as the website reads them. */
async function viewer(db: Db, userId: string) {
  const roles = await db.from("user_org_roles").select("organization_id, organization:organizations(id, type)").eq("user_id", userId).order("created_at", { ascending: true });
  if (roles.error) throw roles.error;
  const orgIds = roles.data.map((row) => row.organization_id);
  if (orgIds.length === 0) throw apiError(403, "Your account isn't part of a company yet.");
  const crewIds = roles.data.filter((row) => ["FC", "TC"].includes(String(row.organization?.type).toUpperCase())).map((row) => row.organization_id);
  return { orgIds, crewIds };
}

async function projectOf(db: Db, projectId: string) {
  const project = await db.from("projects").select("id, name").eq("id", projectId).maybeSingle();
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");
  return project.data;
}

/** A project's Field Reports the way the website's register shows them to this company. */
export async function loadFieldReports(db: Db, userId: string, projectId: string, today: string, site: string): Promise<z.input<typeof ProjectFieldReports>> {
  const [project, me] = await Promise.all([projectOf(db, projectId), viewer(db, userId)]);
  const register = await loadFieldReportRegister(db, { projectId, ...me });
  const name = new Map(register.companies.map((company) => [company.id, company.name]));
  const entriesOf = (id: string) => register.items.filter((item: Row) => item.report_id === id);
  const reports = register.reports.map((report: Row) => {
    const entries = entriesOf(report.id);
    const company = name.get(report.crew_org_id) ?? "Crew";
    return {
      id: report.id as string,
      date: report.report_date as string,
      company,
      status: fieldReportStatus(report, me.orgIds),
      title: fieldReportTitle(entries),
      itemCount: entries.length,
      hours: fieldReportHours(entries),
      photoCount: register.photos.filter((photo: Row) => photo.report_id === report.id).length,
      action: fieldReportOpenLabel(report, entries, me.orgIds, me.crewIds),
      yourMove: isOwnFieldDraft(report, me.crewIds) || fieldReportNeedsReview(report, entries, me.orgIds),
      search: `${company} ${report.id} ${entries.map((item: Row) => item.description).join(" ")}`.toLowerCase(),
    };
  });
  const tiles = fieldRegisterTiles(register.reports, register.items, me.orgIds, today);
  const draft = register.reports.find((report: Row) => isOwnFieldDraft(report, me.crewIds) && report.report_date === today);
  return {
    project: { id: project.id, name: project.name },
    url: `${site}/project/${projectId}/daily-reports`,
    tiles: [
      { label: "Reports today", value: String(tiles.reportsToday), sub: "Reports visible to your company", alert: false },
      { label: "Reported crew hours", value: `${tiles.hoursToday} h`, sub: "Reported today · not payroll", alert: false },
      { label: "Released updates", value: String(tiles.releasedToday), sub: "From today’s reports", alert: false },
      { label: "Awaiting your review", value: String(tiles.pending.length), sub: "Reports with undecided items", alert: tiles.pending.length > 0 },
    ],
    filters: FIELD_REPORT_FILTERS.map((label) => ({ key: label, label, count: label === "All reports" ? reports.length : reports.filter((report) => report.status === label).length })),
    reports,
    ...(register.pair ? { start: "New Field Report" } : {}),
    draftId: draft?.id ?? null,
  };
}

/** Opens today's own draft, starting it when there is none yet. */
export async function startFieldReport(db: Db, userId: string, projectId: string, today: string): Promise<{ id: string }> {
  const [, me] = await Promise.all([projectOf(db, projectId), viewer(db, userId)]);
  const register = await loadFieldReportRegister(db, { projectId, ...me });
  if (!register.pair) throw apiError(403, "Your company doesn't report from the field on this project.");
  const existing = register.reports.find((report: Row) => isOwnFieldDraft(report, me.crewIds) && report.report_date === today);
  if (existing) return { id: existing.id };
  try {
    return { id: await startFieldReportWith(db, { projectId, pair: register.pair, date: today, userId }) };
  } catch (error) {
    throw refusal(error as { code?: string; message?: string });
  }
}

interface Loaded {
  report: Row;
  items: Row[];
  party: boolean;
  ownDraft: boolean;
  reviewer: boolean;
  orgIds: string[];
  userId: string;
}

/** One report as this company may read it: its own in full, another company's by its released items only. */
async function loadReport(db: Db, userId: string, reportId: string): Promise<Loaded> {
  const me = await viewer(db, userId);
  const [header, rows] = await Promise.all([
    db.from("field_reports").select("*").eq("id", reportId).maybeSingle(),
    db.from("field_report_items").select("*").eq("report_id", reportId).order("created_at", { ascending: true }).order("id", { ascending: true }),
  ]);
  if (header.error) throw header.error;
  if (rows.error) throw rows.error;
  const all = rows.data as Row[];
  // Row policies return a header only to its own companies; anyone else gets the released items under a minimal one.
  const report: Row | null = header.data ?? (all[0] ? { id: reportId, project_id: all[0].project_id, crew_org_id: all[0].crew_org_id, reviewer_org_id: all[0].reviewer_org_id, report_date: String(all[0].released_at || all[0].created_at).slice(0, 10), status: "released" } : null);
  if (!report) throw apiError(404, "Field Report not found");
  const party = !!header.data && isFieldReportParty(report, me.orgIds);
  const items = party ? all : all.filter((item) => item.status === "released" || item.status === "converted");
  if (!party && items.length === 0) throw apiError(404, "Field Report not found");
  return { report, items, party, ownDraft: party && isOwnFieldDraft(report, me.crewIds), reviewer: party && me.orgIds.includes(report.reviewer_org_id), orgIds: me.orgIds, userId };
}

type MaterialOrders = Map<string, { status: string; supplier_name: string }>;

/** Each linked material order as it stands, read the way the website's item reads it; an unreadable one is left out. */
async function materialOrders(db: Db, items: Row[]): Promise<MaterialOrders> {
  const linked = items.filter((item) => item.status === "converted" && item.kind === "material" && item.converted_po_id);
  const found = await Promise.all(
    linked.map(async (item) => {
      try {
        return [item.id as string, await fieldMaterialOrderStatusWith(db, item.id)] as const;
      } catch (error) {
        console.error("A material order's status was not read:", error instanceof Error ? error.message : error);
        return [item.id as string, undefined] as const;
      }
    }),
  );
  return new Map(found.flatMap(([id, order]) => (order ? [[id, order] as const] : [])));
}

function itemView(item: Row, loaded: Loaded, orders: MaterialOrders): Item {
  const conversion = loaded.reviewer ? conversionFor(item) : null;
  const order = orders.get(item.id);
  const received = item.received_quantity == null ? null : Number(item.received_quantity);
  return {
    id: item.id,
    kind: item.kind,
    kindLabel: FIELD_KIND_LABEL[item.kind as FieldItemKind] ?? item.kind,
    description: item.description,
    status: item.status,
    statusLabel: FIELD_ITEM_STATUS_LABEL[item.status] ?? item.status,
    meta: fieldItemMeta(item),
    location: item.location ?? null,
    quantity: item.quantity == null ? null : Number(item.quantity),
    unit: item.unit ?? null,
    product: isStructuredMaterialItem(item) ? `SKU ${item.material_context?.sku || "Catalog selection"} · Exact catalog product` : null,
    holdReason: item.hold_reason ?? null,
    canDecide: loaded.reviewer && item.status === "crew_confirmed",
    canRemove: loaded.ownDraft && item.status === "draft",
    orderId: item.status === "converted" ? (item.converted_co_id ?? null) : null,
    purchaseOrderId: item.status === "converted" ? (item.converted_po_id ?? null) : null,
    ...(conversion ? { convert: { kind: conversion, label: fieldConversionLabel(conversion) } } : {}),
    ...(order ? { materialOrder: { status: fieldMaterialOrderStatusLabel(order.status), supplier: order.supplier_name } } : {}),
    ...(order && (received != null || canConfirmFieldDelivery(order.status))
      ? {
          receipt: {
            canConfirm: loaded.party && canConfirmFieldDelivery(order.status),
            unit: item.unit || "pcs",
            quantity: received,
            at: received != null ? (item.received_at ?? null) : null,
            suggested: received ?? (item.quantity == null ? null : Number(item.quantity)),
          },
        }
      : {}),
    ...(loaded.ownDraft && item.status === "draft" && isStructuredMaterialItem(item) ? { request: fieldMaterialRequest(item) } : {}),
  };
}

/** The catalogs a crew picks exact materials from, as the website's picker lists them; none when they can't be read. */
async function materialCatalogs(db: Db, projectId: string): Promise<{ id: string; name: string }[]> {
  try {
    return (await loadPoWizardSuppliers(db, { projectId })).map((supplier) => ({ id: supplier.id, name: supplier.name }));
  } catch (error) {
    console.error("Material catalogs were not read:", error instanceof Error ? error.message : error);
    return [];
  }
}

async function detail(db: Db, loaded: Loaded, site: string): Promise<Detail> {
  const { report, items } = loaded;
  const [project, companies, photos, catalogs, orders] = await Promise.all([
    db.from("projects").select("id, name").eq("id", report.project_id).maybeSingle(),
    db.from("organizations").select("id, name").in("id", [report.crew_org_id, report.reviewer_org_id]),
    db.from("field_report_photos").select("id, storage_path, caption, uploaded_by").eq("report_id", report.id).order("created_at", { ascending: true }),
    loaded.ownDraft ? materialCatalogs(db, report.project_id) : Promise.resolve([]),
    materialOrders(db, items),
  ]);
  if (project.error) throw project.error;
  if (companies.error) throw companies.error;
  if (photos.error) throw photos.error;
  const name = (id: string, fallback: string) => companies.data.find((company) => company.id === id)?.name ?? fallback;
  const paths = photos.data.map((photo) => photo.storage_path);
  const signed = paths.length ? await db.storage.from("field-report-photos").createSignedUrls(paths, 3600) : { data: [], error: null };
  if (signed.error) console.error("Field photo links were not signed:", signed.error.message);
  const link = new Map((signed.data ?? []).map((entry) => [entry.path, entry.signedUrl]));
  const views = items.map((item) => itemView(item, loaded, orders));
  const text = String(report.raw_text ?? "");
  return {
    id: report.id,
    projectId: report.project_id,
    projectName: project.data?.name ?? "Project",
    date: report.report_date,
    number: fieldReportNumber(report.id),
    crew: name(report.crew_org_id, "Crew"),
    reviewer: name(report.reviewer_org_id, "Subcontractor"),
    status: fieldReportStatus(report, loaded.orgIds),
    stats: fieldReportStats(items, photos.data.length),
    draft: loaded.ownDraft
      ? {
          text,
          kinds: FIELD_MANUAL_KINDS.map((key) => ({ key, label: FIELD_KIND_LABEL[key] })),
          hasVoiceNote: !!report.audio_path,
          transcript: report.transcript ?? null,
          submitBlocker: fieldSubmitBlocker(items.length),
          catalogs,
        }
      : null,
    canReview: loaded.reviewer,
    items: loaded.ownDraft ? views : [],
    lanes: loaded.ownDraft ? [] : fieldReportColumns(views).map((lane) => ({ key: lane.id, title: lane.title, description: lane.description, items: lane.items })),
    source: loaded.party && !loaded.ownDraft && (report.raw_text || report.audio_path) ? { text: report.raw_text ?? null, transcript: report.transcript ?? null, hasVoiceNote: !!report.audio_path } : null,
    photos: photos.data.flatMap((photo) => {
      const url = link.get(photo.storage_path);
      return url ? [{ id: photo.id, url, caption: photo.caption ?? null, canRemove: loaded.ownDraft && photo.uploaded_by === loaded.userId }] : [];
    }),
    summary: {
      released: items.filter((item) => item.status === "released" || item.status === "converted").length,
      total: items.length,
      note: loaded.ownDraft ? "Nothing is shared with the project until the reviewer releases it." : fieldReportPrivacyNote(loaded.party),
    },
    url: `${site}/project/${report.project_id}/daily-reports?report=${report.id}`,
  };
}

export async function loadFieldReport(db: Db, userId: string, reportId: string, site: string): Promise<Detail> {
  return detail(db, await loadReport(db, userId, reportId), site);
}

/** The reporting company's own unsubmitted draft, or a refusal in plain words. */
async function ownDraft(db: Db, userId: string, reportId: string): Promise<Loaded> {
  const loaded = await loadReport(db, userId, reportId);
  if (!loaded.party || !loaded.orgIds.includes(loaded.report.crew_org_id)) throw apiError(403, "Only the reporting company can change this report.");
  if (!loaded.ownDraft) throw apiError(409, "This report was already submitted, so it can't be changed.");
  return loaded;
}

async function saveText(db: Db, loaded: Loaded, text: string) {
  if (text === String(loaded.report.raw_text ?? "")) return;
  const saved = await db.from("field_reports").update({ raw_text: text }).eq("id", loaded.report.id).eq("status", "draft").select("id");
  if (saved.error) throw refusal(saved.error);
  if (!saved.data.length) throw apiError(409, "This report was already submitted, so it can't be changed.");
  loaded.report.raw_text = text;
}

export async function saveFieldReportText(db: Db, userId: string, reportId: string, text: string, site: string): Promise<Detail> {
  const loaded = await ownDraft(db, userId, reportId);
  await saveText(db, loaded, text);
  return detail(db, loaded, site);
}

export async function addFieldReportItem(db: Db, userId: string, input: z.infer<typeof FieldReportItemInput>, site: string): Promise<Detail> {
  const problem = fieldItemProblem(input);
  if (problem) throw apiError(400, problem);
  const loaded = await ownDraft(db, userId, input.id);
  try {
    await addFieldItemWith(db, loaded.report, { kind: input.kind, description: input.description, location: input.location, quantity: input.quantity ?? null, unit: input.unit }, userId);
  } catch (error) {
    throw refusal(error as { code?: string; message?: string });
  }
  return loadFieldReport(db, userId, input.id, site);
}

export async function removeFieldReportItem(db: Db, userId: string, itemId: string, site: string): Promise<Detail> {
  const item = await db.from("field_report_items").select("id, report_id, status").eq("id", itemId).maybeSingle();
  if (item.error) throw item.error;
  if (!item.data) throw apiError(404, "Item not found");
  await ownDraft(db, userId, item.data.report_id);
  const removed = await db.from("field_report_items").delete().eq("id", itemId).eq("status", "draft").select("id");
  if (removed.error) throw refusal(removed.error);
  if (!removed.data.length) throw apiError(409, "This item was already submitted, so it can't be removed.");
  return loadFieldReport(db, userId, item.data.report_id, site);
}

async function allowedCatalog(db: Db, projectId: string, supplierId: string): Promise<void> {
  const catalogs = await loadPoWizardSuppliers(db, { projectId });
  if (!catalogs.some((catalog) => catalog.id === supplierId)) throw apiError(404, "That catalog isn't available on this project.");
}

/** One screen of a catalog for the reporting company's own draft. No price is read. */
export async function browseFieldReportCatalog(db: Db, userId: string, input: z.output<typeof PurchaseOrderCatalogInput>): Promise<z.input<typeof PurchaseOrderCatalog>> {
  const loaded = await ownDraft(db, userId, input.id);
  await allowedCatalog(db, loaded.report.project_id, input.supplierId);
  return browseCatalog(db, loaded.report.project_id, input.supplierId, input);
}

/** The price-free product, quantity and packaging the website's picker saves for this choice. */
async function materialSelection(db: Db, supplierId: string, catalogItemId: string, choice: { byPackage?: boolean | undefined; count: number; lengthFt?: number | undefined; note?: string | undefined }) {
  const problem = fieldMaterialProblem(choice.count);
  if (problem) throw apiError(400, problem);
  const found = await db.from("catalog_items").select(PRODUCT_COLUMNS).eq("id", catalogItemId).eq("supplier_id", supplierId).eq("is_active", true).maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) throw apiError(409, "This product is no longer in the catalog. Remove the request and pick the product again.");
  const product = found.data as unknown as CatalogProduct;
  const line = quantityLineItem(product, { byPackage: choice.byPackage ?? productPackaging(product).hasBundle, count: choice.count, lengthFt: choice.lengthFt ?? 12, notes: choice.note ?? "" }, {}, "field-request");
  return fieldMaterialSelection(line);
}

/** Adds an exact catalog product and quantity to the reporting company's own draft, saved as the website's picker saves it. */
export async function addFieldReportMaterial(db: Db, userId: string, input: z.infer<typeof FieldReportMaterialInput>, site: string): Promise<Detail> {
  const loaded = await ownDraft(db, userId, input.id);
  const report = loaded.report;
  if (input.replaceItemId && !loaded.items.some((item) => item.id === input.replaceItemId && item.kind === "material" && item.status === "draft")) {
    throw apiError(409, "The item this product was for is no longer on the draft.");
  }
  await allowedCatalog(db, report.project_id, input.supplierId);
  const selection = await materialSelection(db, input.supplierId, input.catalogItemId, input);
  const saved = await db.from("field_report_items").insert({
    ...selection,
    supplier_id: input.supplierId,
    location: input.location?.trim() || null,
    report_id: report.id,
    project_id: report.project_id,
    crew_org_id: report.crew_org_id,
    reviewer_org_id: report.reviewer_org_id,
    kind: "material",
    created_by: userId,
    status: "draft",
    ai_generated: false,
  });
  if (saved.error) throw refusal(saved.error);
  if (input.replaceItemId) {
    const replaced = await db.from("field_report_items").delete().eq("id", input.replaceItemId).eq("report_id", report.id).eq("status", "draft");
    if (replaced.error) console.error("The replaced material item was not removed:", replaced.error.message);
  }
  return loadFieldReport(db, userId, input.id, site);
}

/** Changes a saved request's quantity, note and place; its product and packaging stay as picked. */
export async function updateFieldReportMaterial(db: Db, userId: string, input: z.infer<typeof FieldMaterialUpdateInput>, site: string): Promise<Detail> {
  const item = await db.from("field_report_items").select("id, report_id, status, kind, catalog_item_id, supplier_id, material_context, location").eq("id", input.id).maybeSingle();
  if (item.error) throw item.error;
  if (!item.data) throw apiError(404, "Item not found");
  await ownDraft(db, userId, item.data.report_id);
  if (item.data.status !== "draft") throw apiError(409, "This item was already submitted, so it can't be changed.");
  if (!isStructuredMaterialItem(item.data)) throw apiError(409, "Choose the exact product for this request first.");
  const context = item.data.material_context as { unit_mode?: string; length_ft?: number; item_notes?: string } | null;
  const selection = await materialSelection(db, item.data.supplier_id!, item.data.catalog_item_id!, {
    byPackage: context?.unit_mode === "BUNDLE",
    count: input.count,
    lengthFt: input.lengthFt ?? context?.length_ft,
    note: input.note ?? context?.item_notes,
  });
  const location = input.location === undefined ? item.data.location : input.location.trim() || null;
  const saved = await db.from("field_report_items").update({ ...selection, location }).eq("id", input.id).eq("status", "draft").select("id");
  if (saved.error) throw refusal(saved.error);
  if (!saved.data.length) throw apiError(409, "This item was already submitted, so it can't be changed.");
  return loadFieldReport(db, userId, item.data.report_id, site);
}

function fileBytes(image: string): Uint8Array | null {
  try {
    const raw = atob(image.replace(/\s/g, ""));
    const bytes = new Uint8Array(raw.length);
    for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

/** Attaches one jobsite photo to the reporting company's own draft, stored where the website stores them. */
export async function addFieldReportPhoto(db: Db, userId: string, input: z.infer<typeof FieldReportPhotoInput>, site: string): Promise<Detail> {
  const bytes = fileBytes(input.image);
  if (!bytes) throw apiError(400, "This photo couldn't be read. Try another one.");
  const problem = fieldPhotoProblem(input.type, bytes.length);
  if (problem) throw apiError(400, problem);
  const loaded = await ownDraft(db, userId, input.id);
  const id = crypto.randomUUID();
  const path = `${loaded.report.id}/${id}.${FIELD_PHOTO_TYPES[input.type]}`;
  const stored = await db.storage.from("field-report-photos").upload(path, bytes, { contentType: input.type, cacheControl: "3600", upsert: false });
  if (stored.error) {
    console.error("Field photo was not stored:", stored.error.message);
    throw apiError(409, "The photo couldn't be added to this report.");
  }
  const saved = await db.from("field_report_photos").insert({ id, report_id: loaded.report.id, project_id: loaded.report.project_id, uploaded_by: userId, storage_path: path });
  if (saved.error) {
    await db.storage.from("field-report-photos").remove([path]);
    throw refusal(saved.error);
  }
  return detail(db, loaded, site);
}

/** Takes a photo off the draft; only the person who added it can, as on the website. */
export async function removeFieldReportPhoto(db: Db, userId: string, photoId: string, site: string): Promise<Detail> {
  const photo = await db.from("field_report_photos").select("id, report_id, storage_path, uploaded_by").eq("id", photoId).maybeSingle();
  if (photo.error) throw photo.error;
  if (!photo.data) throw apiError(404, "Photo not found");
  const loaded = await ownDraft(db, userId, photo.data.report_id);
  if (photo.data.uploaded_by !== userId) throw apiError(403, "Only the person who added this photo can remove it.");
  const removed = await db.from("field_report_photos").delete().eq("id", photoId).select("id");
  if (removed.error) throw refusal(removed.error);
  if (!removed.data.length) throw apiError(409, "This photo can no longer be removed.");
  const cleared = await db.storage.from("field-report-photos").remove([photo.data.storage_path]);
  if (cleared.error) console.error("Field photo file was not removed:", cleared.error.message);
  return detail(db, loaded, site);
}

/** Saves a recording as the draft's voice note, replacing an earlier one; the sorter reads it on the next sort. */
export async function saveFieldReportVoiceNote(db: Db, userId: string, input: z.infer<typeof FieldReportVoiceNoteInput>, site: string): Promise<Detail> {
  const bytes = fileBytes(input.audio);
  if (!bytes) throw apiError(400, "This recording couldn't be read. Record the voice note again.");
  const problem = fieldVoiceNoteProblem(input.type, bytes.length);
  if (problem) throw apiError(400, problem);
  const extension = fieldVoiceNoteExtension(input.type)!;
  const loaded = await ownDraft(db, userId, input.id);
  const path = `${loaded.report.id}/${Date.now()}.${extension}`;
  const stored = await db.storage.from("field-audio").upload(path, bytes, { contentType: extension === "m4a" ? "audio/mp4" : "audio/webm", upsert: false });
  if (stored.error) {
    console.error("Voice note was not stored:", stored.error.message);
    throw apiError(409, "The voice note couldn't be saved to this report.");
  }
  const previous: string | null = loaded.report.audio_path ?? null;
  const saved = await db.from("field_reports").update({ audio_path: path, transcript: null }).eq("id", loaded.report.id).eq("status", "draft").select("id");
  if (saved.error || !saved.data.length) {
    await db.storage.from("field-audio").remove([path]);
    if (saved.error) throw refusal(saved.error);
    throw apiError(409, "This report was already submitted, so it can't be changed.");
  }
  // The replaced recording is cleared when this person made it; someone else's stays, as on the website.
  if (previous) await db.storage.from("field-audio").remove([previous]);
  loaded.report.audio_path = path;
  loaded.report.transcript = null;
  return detail(db, loaded, site);
}

/** A short-lived link to listen to the voice note; only the report's own two companies get one. */
export async function fieldReportVoiceNoteLink(db: Db, userId: string, reportId: string): Promise<{ url: string }> {
  const loaded = await loadReport(db, userId, reportId);
  if (!loaded.party || !loaded.report.audio_path) throw apiError(404, "This report has no voice note.");
  const signed = await db.storage.from("field-audio").createSignedUrl(loaded.report.audio_path, 600);
  if (signed.error || !signed.data?.signedUrl) throw apiError(404, "The voice note couldn't be opened.");
  return { url: signed.data.signedUrl };
}

/** Saves what was typed, then has the website's sorter turn it into draft items. */
export async function sortFieldReport(db: Db, userId: string, reportId: string, text: string, site: string): Promise<z.input<typeof FieldReportSorted>> {
  const loaded = await ownDraft(db, userId, reportId);
  const problem = fieldSortProblem(text, !!loaded.report.audio_path);
  if (problem) throw apiError(400, problem);
  await saveText(db, loaded, text);
  let found;
  try {
    found = await sortFieldReportWith(db, loaded.report, userId);
  } catch (error) {
    console.error("Field Report was not sorted:", error instanceof Error ? error.message : error);
    throw apiError(502, error instanceof Error && error.message ? error.message : "Could not sort the update");
  }
  const message = sortedFieldItemsMessage(found);
  return { report: await loadFieldReport(db, userId, reportId, site), added: found.length, message: found.length ? message.title : `${message.title}. ${message.description}` };
}

export async function submitFieldReport(db: Db, userId: string, reportId: string, text: string, site: string): Promise<Detail> {
  const loaded = await ownDraft(db, userId, reportId);
  const blocker = fieldSubmitBlocker(loaded.items.length);
  if (blocker) throw apiError(400, blocker);
  await saveText(db, loaded, text);
  const sent = await db.rpc("submit_field_report", { p_report_id: reportId });
  if (sent.error) throw refusal(sent.error);
  return loadFieldReport(db, userId, reportId, site);
}

export async function deleteFieldReportDraft(db: Db, userId: string, reportId: string): Promise<{ deleted: boolean }> {
  await ownDraft(db, userId, reportId);
  const url = supabaseUrl();
  const serviceKey = supabaseServiceKey();
  if (!url || !serviceKey) throw apiError(503, "Draft deletion is not available right now.");
  const failure = await deleteFieldReportDraftWith(db, adminClient(url, serviceKey), userId, reportId);
  if (failure) throw apiError(409, failure);
  return { deleted: true };
}

/** Releases an item to the project or holds it back with a reason, through the website's own decision. */
export async function decideFieldReportItem(db: Db, userId: string, input: z.infer<typeof FieldItemDecisionInput>, site: string): Promise<Detail> {
  const problem = fieldDecisionProblem(input);
  if (problem) throw apiError(400, problem);
  const item = await db.from("field_report_items").select("id, report_id, status").eq("id", input.id).maybeSingle();
  if (item.error) throw item.error;
  if (!item.data) throw apiError(404, "Item not found");
  const loaded = await loadReport(db, userId, item.data.report_id);
  if (!loaded.reviewer) throw apiError(403, "Only the reviewing company can release or hold this item.");
  if (item.data.status !== "crew_confirmed") throw apiError(409, "This item was already decided.");
  const decided = await db.rpc("decide_field_item", { p_item_id: input.id, p_decision: input.decision, ...(input.decision === "hold" ? { p_reason: input.reason!.trim() } : {}) });
  if (decided.error) throw refusal(decided.error);
  return loadFieldReport(db, userId, item.data.report_id, site);
}

/** The item with the report it belongs to, as this person may read it. */
async function itemOf(db: Db, userId: string, itemId: string): Promise<{ item: Row; loaded: Loaded }> {
  const item = await db.from("field_report_items").select("*").eq("id", itemId).maybeSingle();
  if (item.error) throw item.error;
  if (!item.data) throw apiError(404, "Item not found");
  return { item: item.data, loaded: await loadReport(db, userId, item.data.report_id) };
}

/** Turns an extra-work item into a draft work order, or a material item into a draft material order, through the website's own saves. */
export async function convertFieldReportItem(db: Db, userId: string, itemId: string, site: string): Promise<z.input<typeof FieldItemConverted>> {
  const { item, loaded } = await itemOf(db, userId, itemId);
  if (!loaded.reviewer) throw apiError(403, "Only the reviewing company can turn this item into an order.");
  if (item.status === "converted") throw apiError(409, "This item was already turned into an order.");
  const kind = conversionFor(item);
  if (!kind) throw apiError(409, "This item can't be turned into an order.");
  let id: string;
  try {
    id = kind === "work_order" ? await createWorkOrderFromItemWith(db, item, userId) : await createMaterialOrderFromItemWith(db, item);
  } catch (error) {
    throw refusal(error as { code?: string; message?: string });
  }
  const trim = kind === "material_order" && !!trimRequestFromMaterialContext(item.description, item.material_context);
  const told = fieldConversionMessage(kind);
  return {
    report: await loadFieldReport(db, userId, item.report_id, site),
    orderId: kind === "work_order" ? id : null,
    purchaseOrderId: kind === "material_order" ? id : null,
    // Matching a written trim request to the project's trim is done on the website.
    message: trim ? `${told.title}. Choose the project-matched trim on the website before sending.` : `${told.title}. ${told.description}`,
  };
}

/** Records how much of a material request arrived on site, through the website's own confirmation. */
export async function confirmFieldReportDelivery(db: Db, userId: string, input: z.infer<typeof FieldItemReceiptInput>, site: string): Promise<Detail> {
  const problem = fieldReceiptProblem(input.quantity);
  if (problem) throw apiError(400, problem);
  const { item, loaded } = await itemOf(db, userId, input.id);
  if (!loaded.party) throw apiError(403, "Only the report's own companies can confirm this delivery.");
  if (item.kind !== "material" || !item.converted_po_id) throw apiError(409, "There is no material order on this item.");
  try {
    await confirmFieldDeliveryWith(db, input.id, input.quantity);
  } catch (error) {
    throw refusal(error as { code?: string; message?: string });
  }
  return loadFieldReport(db, userId, item.report_id, site);
}
