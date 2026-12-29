import { catalogProductPicture } from "@/lib/catalogProductPicture";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { ApiRouteError, apiError } from "@/lib/api-route";
import { fullAddress } from "@/lib/api-schemas/project-overview";
import {
  deliveryText,
  draftLineProblem,
  lineEdit,
  previewLine,
  previewSummary,
  requestedDayProblem,
  supplierNote,
  withQuantity,
  type Draft,
  type PurchaseOrderBuilder,
  type PurchaseOrderCatalog,
  type PurchaseOrderCatalogInput,
  type PurchaseOrderPacks,
  type PurchaseOrderPreview,
  type SavedPurchaseOrder,
} from "@/lib/api-schemas/purchase-order-create";
import { filterSequenceFrom, funnelStep, funnelValueLabel, funnelValues } from "@/lib/catalogFunnelSteps";
import { applyCatalogFilters } from "@/lib/catalogNotListed";
import { CATEGORY_FUNNELS, naturalCompare } from "@/lib/categoryFunnels";
import { HARDWARE_FIELDS, advanceHardware, classifyHardware, filterHardware, hardwareOptions, type HardwareSelection } from "@/lib/hardwareFunnel";
import { refusal } from "@/lib/phone-orders.server";
import { actOnPurchaseOrder, loadPurchaseOrder, mayCreatePurchaseOrders, purchaseOrderViewer } from "@/lib/phone-purchase-orders.server";
import { productPackaging, productSpecs, quantityLineItem } from "@/lib/poQuantity";
import { approvedEstimateTax, hasApprovedEstimate, loadEstimatePacks, loadPoWizardSuppliers, packItemToLineItem, type EstimatePacks } from "@/lib/poWizardData";
import { createPurchaseOrderWith, poDraftTotals, poLinesToWizardItems, resolvePricingOwnerOrgId, updatePurchaseOrderWith } from "@/lib/poWizardSave";
import { loadPurchaseOrderRouting } from "@/lib/purchaseOrdersData";
import { FIELD_LABELS, FILTERABLE_FIELDS, SECONDARY_DISPLAY_NAMES, type CatalogProduct, type POWizardV2Data, type POWizardV2LineItem, type ProjectSupplier } from "@/types/poWizardV2";
import type { POLineItem, PurchaseOrder } from "@/types/purchaseOrder";

type Db = SupabaseClient<Database>;
type Builder = z.input<typeof PurchaseOrderBuilder>;
type Catalog = z.input<typeof PurchaseOrderCatalog>;
type Preview = z.input<typeof PurchaseOrderPreview>;
type Saved = z.input<typeof SavedPurchaseOrder>;
type Product = Catalog["products"][number];

interface Ctx {
  project: { id: string; name: string; address: string | null };
  orgId: string;
  isSupplier: boolean;
  canCreate: boolean;
  blocked: string | null;
  /** A Subcontractor on a project where the General Contractor carries materials sees no prices. */
  hidePricing: boolean;
  buyerOrgId: string | null;
  suppliers: ProjectSupplier[];
}

/** Who is building the order, for which project, and what the website's wizard would offer them. */
async function context(db: Db, userId: string, projectId: string): Promise<Ctx> {
  const [project, me, mayCreate] = await Promise.all([
    db.from("projects").select("id, name, address, city, state, zip").eq("id", projectId).maybeSingle(),
    purchaseOrderViewer(db, userId),
    mayCreatePurchaseOrders(db, userId),
  ]);
  if (project.error) throw project.error;
  if (!project.data) throw apiError(404, "Project not found");

  let ownSupplierId: string | null = null;
  let buyerOrgId: string | null = null;
  if (me.isSupplier) {
    const [own, buyer] = await Promise.all([
      db.from("suppliers").select("id").eq("organization_id", me.orgId).limit(1).maybeSingle(),
      db.rpc("resolve_supplier_po_buyer_org", { _project_id: projectId, _supplier_org_id: me.orgId }),
    ]);
    ownSupplierId = own.data?.id ?? null;
    buyerOrgId = (buyer.data as string | null) ?? null;
  }
  const [routing, suppliers] = await Promise.all([
    loadPurchaseOrderRouting(db, { projectId, orgId: me.orgId, isTC: me.isTC }),
    loadPoWizardSuppliers(db, { projectId, restrictToSupplierId: me.isSupplier ? (ownSupplierId ?? undefined) : undefined }),
  ]);
  const canCreate = me.isSupplier ? true : mayCreate;
  return {
    project: { id: project.data.id, name: project.data.name, address: fullAddress(project.data.address, project.data.city, project.data.state, project.data.zip) },
    orgId: me.orgId,
    isSupplier: me.isSupplier,
    canCreate,
    blocked: canCreate ? null : "Your account doesn't have permission to create purchase orders. Ask your company admin to turn it on.",
    hidePricing: me.isTC && routing.materialResponsibility === "GC",
    buyerOrgId,
    suppliers,
  };
}

/** The label of the list's create button, or null when this account may not create purchase orders. */
export async function purchaseOrderCreateLabel(db: Db, userId: string, isSupplier: boolean): Promise<string | null> {
  return isSupplier || (await mayCreatePurchaseOrders(db, userId)) ? "Create PO" : null;
}

interface Editing {
  po: PurchaseOrder;
  /** The saved lines as the wizard edits them, by line id. */
  items: Map<string, POWizardV2LineItem>;
}

/** A draft purchase order that may still be edited, with its lines as the wizard reads them. */
async function editable(db: Db, userId: string, poId: string, site: string): Promise<Editing & { ctx: Ctx }> {
  const loaded = await loadPurchaseOrder(db, userId, poId, site);
  if (loaded.po.status !== "ACTIVE") throw apiError(409, "This purchase order has already been sent, so it can't be edited.");
  if (!loaded.po.project_id) throw apiError(409, "This purchase order isn't tied to a project.");
  const ctx = await context(db, userId, loaded.po.project_id);
  if (!ctx.canCreate) throw apiError(403, ctx.blocked ?? "Your account can't edit purchase orders.");
  const items = poLinesToWizardItems(loaded.lines as POLineItem[], new Map(), (line) => line.id);
  return { po: loaded.po, items: new Map(items.map((item) => [item.id, item])), ctx };
}

/** The saved order's supplier is always offered when editing, even one the project no longer lists. */
function suppliersFor(ctx: Ctx, editing: Editing | null): ProjectSupplier[] {
  const saved = editing?.po.supplier;
  if (!saved || !editing?.po.supplier_id || ctx.suppliers.some((s) => s.id === editing.po.supplier_id)) return ctx.suppliers;
  return [...ctx.suppliers, { id: editing.po.supplier_id, name: saved.name, supplier_code: saved.supplier_code ?? "", organization_id: "" }];
}

async function builder(db: Db, ctx: Ctx, editing: Editing | null): Promise<Builder> {
  const offered = editing ? suppliersFor(ctx, editing).filter((s) => s.id === editing.po.supplier_id) : ctx.suppliers;
  const suppliers = await Promise.all(
    offered.map(async (supplier, index) => {
      const [has, tax] = await Promise.all([hasApprovedEstimate(db, ctx.project.id, supplier.id), approvedEstimateTax(db, ctx.project.id, supplier.id)]);
      return { id: supplier.id, name: supplier.name, note: supplierNote(supplier, index), hasEstimate: has, taxPercent: tax ?? 0 };
    }),
  );
  let draft: Draft | null = null;
  if (editing) {
    const po = editing.po;
    draft = {
      supplierId: po.supplier_id!,
      ...(po.ready_for_delivery_at ? { deliveryDay: po.ready_for_delivery_at.slice(0, 10) } : {}),
      notes: po.notes ?? "",
      taxPercent: po.sales_tax_percent ?? 0,
      ...(po.source_estimate_id && po.source_pack_name ? { pack: { estimateId: po.source_estimate_id, name: po.source_pack_name } } : {}),
      packModified: po.pack_modified === true,
      lines: [...editing.items.values()].map((item) => {
        const edit = lineEdit(item, null);
        return { key: item.id, lineId: item.id, count: edit.count, ...(edit.lengthFt ? { lengthFt: edit.lengthFt } : {}), ...(item.item_notes ? { note: item.item_notes } : {}) };
      }),
    };
  }
  return {
    project: ctx.project,
    canCreate: ctx.canCreate,
    blocked: ctx.blocked,
    suppliers,
    priceHidden: ctx.hidePricing,
    saveLabel: editing ? "Save changes" : "Create PO",
    sendLabel: editing ? null : ctx.isSupplier ? "Send for Approval" : "Create & Send",
    editing: editing && draft ? { id: editing.po.id, number: editing.po.po_number, draft } : null,
  };
}

/** What the builder opens with for a new purchase order on this project. */
export async function loadPurchaseOrderBuilder(db: Db, userId: string, projectId: string): Promise<Builder> {
  return builder(db, await context(db, userId, projectId), null);
}

/** What the builder opens with to edit a draft purchase order. */
export async function loadPurchaseOrderEdit(db: Db, userId: string, poId: string, site: string): Promise<Builder> {
  const editing = await editable(db, userId, poId, site);
  return builder(db, editing.ctx, editing);
}

function allowedSupplier(ctx: Ctx, supplierId: string, editing: Editing | null): ProjectSupplier {
  const supplier = suppliersFor(ctx, editing).find((s) => s.id === supplierId);
  if (!supplier) throw apiError(404, "That supplier isn't available on this project.");
  return supplier;
}

/** The approved estimate's packs for one supplier, as the website's "From estimate" lists them. */
export async function loadPurchaseOrderPacks(db: Db, userId: string, projectId: string, supplierId: string): Promise<z.input<typeof PurchaseOrderPacks>> {
  const ctx = await context(db, userId, projectId);
  allowedSupplier(ctx, supplierId, null);
  const loaded = await loadEstimatePacks(db, projectId, supplierId);
  return {
    estimate: loaded.estimateId ? { id: loaded.estimateId, name: loaded.estimateName } : null,
    packs: loaded.packs.map((pack) => ({
      name: pack.name,
      matched: pack.items.every((item) => !!item.catalog_item_id),
      ordered: loaded.orderedPackNames.has(pack.name),
      // Prices stay on the server: they are saved with the order, never sent to the phone here.
      items: pack.items.map((item) => ({ id: item.id, description: item.description, quantity: item.quantity, unit: item.uom, inCatalog: !!item.catalog_item_id })),
    })),
  };
}

// ── Catalog ─────────────────────────────────────────────────────────────────

export const PRODUCT_COLUMNS = "id, supplier_sku, name, description, category, secondary_category, dimension, length, color, thickness, wood_species, finish, manufacturer, bundle_type, bundle_qty, uom_default";
const HARDWARE_HEADINGS = ["What are you connecting?", "Application / mount style", "Member / hardware size"];
const HARDWARE_LABELS: Record<string, string> = { family: "Connecting", application: "Application", size: "Size" };

function productOut(product: CatalogProduct): Product {
  const { isEngineered, hasBundle, bundleQty } = productPackaging(product);
  const name = product.name || product.description;
  return {
    id: product.id,
    sku: product.supplier_sku,
    name,
    detail: productSpecs(product) || null,
    description: product.description && product.description !== name ? product.description : null,
    unit: isEngineered ? "LF" : product.uom_default,
    packageName: hasBundle && !isEngineered ? product.bundle_type : null,
    packageSize: hasBundle && !isEngineered ? bundleQty : null,
    engineered: isEngineered,
    image: productPicture(product),
  };
}

/** The picker's picture for a product, as an address a phone can load; the illustration warning travels with it. */
function productPicture(product: CatalogProduct): Product["image"] {
  const picture = catalogProductPicture(product);
  const site = process.env["LOVABLE_SITE_URL"]?.replace(/\/$/, "");
  if (!picture || !site) return null;
  return { url: picture.url.startsWith("/") ? `${site}${picture.url}` : picture.url, label: picture.label, alt: picture.alt };
}

const emptyCatalog = (view: string, title: string): Catalog => ({ view, title, caption: null, categories: [], recent: [], types: [], choice: null, filters: {}, passed: [], applied: [], products: [] });

/** One screen of the catalog: categories, a type list, the next question, or the matching products. */
export async function browsePurchaseOrderCatalog(db: Db, userId: string, input: z.output<typeof PurchaseOrderCatalogInput>): Promise<Catalog> {
  const ctx = await context(db, userId, input.id);
  const supplier = ctx.suppliers.find((s) => s.id === input.supplierId);
  if (!supplier) throw apiError(404, "That supplier isn't available on this project.");
  return browseCatalog(db, ctx.project.id, supplier.id, input);
}

/** The catalog itself, once the caller has checked that this person may browse this supplier for this project. No price is read. */
export async function browseCatalog(db: Db, projectId: string, supplierId: string, input: Omit<z.output<typeof PurchaseOrderCatalogInput>, "id" | "supplierId">): Promise<Catalog> {
  const config = input.category ? CATEGORY_FUNNELS[input.category] : undefined;
  if (input.category && !config) throw apiError(404, "That part of the catalog isn't available.");

  // Search: across the whole catalog, or inside the category and type the person is in.
  const search = input.search?.trim() ?? "";
  if (search.length >= 2) {
    const found = await db.rpc("search_catalog_v3", {
      p_query: search,
      p_supplier_id: supplierId,
      p_category: (config?.dbCategory ?? null)!,
      p_secondary: (input.type ?? null)!,
      p_limit: 50,
    });
    if (found.error) throw found.error;
    return { ...emptyCatalog("products", `Search "${search}"`), products: ((found.data ?? []) as unknown as CatalogProduct[]).map(productOut) };
  }

  // Home: the supplier's categories and what this project ordered lately.
  if (!config) {
    const [facets, recent] = await Promise.allSettled([
      db.rpc("catalog_facets", { p_supplier_id: supplierId }),
      db.rpc("recent_catalog_items", { p_supplier_id: supplierId, p_project_id: projectId, p_days: 90, p_limit: 12 }),
    ]);
    const byDb = new Map<string, number>();
    if (facets.status === "fulfilled") {
      const data = facets.value.data as { categories?: { category: string; n: number }[] } | null;
      for (const facet of data?.categories ?? []) byDb.set(facet.category, facet.n);
    }
    const categories = Object.entries(CATEGORY_FUNNELS)
      .map(([key, cfg]) => ({ key, name: cfg.displayName, count: byDb.get(cfg.dbCategory) ?? 0 }))
      .filter((c) => c.count > 0)
      .sort((a, b) => b.count - a.count);
    // Recent rows come without packaging; read the full products so the quantity step has it.
    const recentIds = recent.status === "fulfilled" ? ((recent.value.data ?? []) as { id: string }[]).slice(0, 3).map((row) => row.id) : [];
    const full = recentIds.length ? await db.from("catalog_items").select(PRODUCT_COLUMNS).in("id", recentIds).eq("supplier_id", supplierId).eq("is_active", true) : { data: [] };
    const fullById = new Map(((full.data ?? []) as unknown as CatalogProduct[]).map((row) => [row.id, row]));
    return { ...emptyCatalog("home", "Add Materials"), categories, recent: recentIds.flatMap((id) => (fullById.has(id) ? [productOut(fullById.get(id)!)] : [])) };
  }

  const dbCategory = config.dbCategory;
  const base = () => db.from("catalog_items").select(PRODUCT_COLUMNS).eq("supplier_id", supplierId).eq("category", dbCategory as never).eq("is_active", true);

  // Hardware: connecting what, application, size, then the models.
  if (config.pattern === "hardware") {
    const all: CatalogProduct[] = [];
    for (let offset = 0; ; offset += 500) {
      const page = await base().order("id").range(offset, offset + 499);
      if (page.error) throw page.error;
      const batch = (page.data ?? []) as unknown as CatalogProduct[];
      all.push(...batch);
      if (batch.length < 500) break;
    }
    const rows = all.map(classifyHardware);
    const picked: HardwareSelection = {};
    for (const field of HARDWARE_FIELDS) if (input.filters?.[field]) picked[field] = input.filters[field];
    const start = input.showAll ? HARDWARE_FIELDS.length : HARDWARE_FIELDS.findIndex((field) => !picked[field]);
    const state = start < 0 || input.showAll ? { selection: picked, index: HARDWARE_FIELDS.length } : advanceHardware(rows, picked, start);
    const candidates = filterHardware(rows, state.selection);
    const filters = Object.fromEntries(Object.entries(state.selection).filter((entry): entry is [string, string] => !!entry[1]));
    const applied = HARDWARE_FIELDS.flatMap((field) => (state.selection[field] ? [{ label: HARDWARE_LABELS[field] ?? field, value: state.selection[field]! }] : []));
    const field = HARDWARE_FIELDS[state.index];
    if (field) {
      return {
        ...emptyCatalog("choices", HARDWARE_HEADINGS[state.index] ?? "Select Hardware"),
        caption: `Step ${state.index + 1} of 5`,
        choice: { field, options: hardwareOptions(candidates, field).map((option) => ({ ...option, label: option.value })), total: candidates.length },
        filters,
        passed: [],
        applied,
      };
    }
    return { ...emptyCatalog("products", "Pick model & finish"), caption: `${candidates.length} matching products`, filters, applied, products: candidates.map((row) => productOut(row.product)) };
  }

  // A category that only lists and searches.
  if (config.pattern === "search") {
    const list = await base().order("name", { nullsFirst: false }).limit(200);
    if (list.error) throw list.error;
    const products = ((list.data ?? []) as unknown as CatalogProduct[]).map(productOut);
    return { ...emptyCatalog("products", config.displayName), caption: `${products.length} products`, products };
  }

  // A category that asks for its type first.
  if (config.pattern === "hybrid" && !input.type) {
    const facets = await db.rpc("catalog_facets", { p_supplier_id: supplierId });
    if (facets.error) throw facets.error;
    const data = facets.data as { secondaries?: { category: string; secondary_category: string; n: number }[] } | null;
    const types = (data?.secondaries ?? [])
      .filter((row) => row.category === dbCategory)
      .map((row) => ({ value: row.secondary_category, label: SECONDARY_DISPLAY_NAMES[row.secondary_category] || row.secondary_category, count: row.n }));
    return { ...emptyCatalog("types", config.displayName), types };
  }

  // The step-by-step filter: a fixed run of questions, or the fields these products actually carry.
  const scoped = () => (input.type ? base().eq("secondary_category", input.type) : base());
  let sequence = config.funnelFields ?? [];
  if (sequence.length === 0) {
    const fields = await db.from("catalog_items").select(FILTERABLE_FIELDS.join(",")).eq("supplier_id", supplierId).eq("category", dbCategory as never).eq("is_active", true).match(input.type ? { secondary_category: input.type } : {});
    sequence = fields.error ? [] : filterSequenceFrom((fields.data ?? []) as unknown as Record<string, unknown>[]);
  }
  const filters: Record<string, string> = {};
  for (const field of sequence) if (input.filters?.[field]) filters[field] = input.filters[field];
  const passed = new Set((input.passed ?? []).filter((field) => sequence.includes(field)));
  for (const field of Object.keys(filters)) passed.add(field);
  const label = (field: string) => config.fieldLabels?.[field] || FIELD_LABELS[field] || field;
  const applied = () => sequence.flatMap((field) => (filters[field] ? [{ label: label(field), value: funnelValueLabel(field, filters[field]) }] : []));
  const typeLabel = input.type ? SECONDARY_DISPLAY_NAMES[input.type] || input.type : null;

  if (!input.showAll) {
    for (let index = 0; index < sequence.length; index++) {
      const field = sequence[index]!;
      if (passed.has(field)) continue;
      const found = await applyCatalogFilters(scoped(), filters);
      if (found.error) throw found.error;
      const { values, totalProducts } = funnelValues((found.data ?? []) as unknown as Record<string, unknown>[], field, config.naturalOrder);
      const step = funnelStep(values, totalProducts);
      passed.add(field);
      if (step.kind === "skip") continue;
      if (step.kind === "apply") {
        filters[field] = step.value;
        continue;
      }
      passed.delete(field);
      return {
        ...emptyCatalog("choices", `Select ${label(field)}`),
        caption: [`Step ${index + 1} of ${sequence.length}`, typeLabel].filter(Boolean).join(" · "),
        choice: { field, options: step.options.map((option) => ({ ...option, label: funnelValueLabel(field, option.value) })), total: totalProducts },
        filters,
        passed: [...passed],
        applied: applied(),
      };
    }
  }

  const list = await applyCatalogFilters(scoped(), filters).limit(100);
  if (list.error) throw list.error;
  const rows = (list.data ?? []) as unknown as CatalogProduct[];
  if (config.naturalOrder) rows.sort((a, b) => naturalCompare(a.name ?? "", b.name ?? ""));
  return {
    ...emptyCatalog("products", typeLabel ?? config.displayName),
    caption: `${rows.length} matching products`,
    filters,
    passed: [...passed],
    applied: applied(),
    products: rows.map(productOut),
  };
}

// ── Draft → order ───────────────────────────────────────────────────────────

interface Resolved {
  supplier: ProjectSupplier;
  data: POWizardV2Data;
  lines: { key: string; item: POWizardV2LineItem; product: { packageName: string | null; packageSize: number | null } | null }[];
}

/** Turns what the phone sent into the wizard's own data: every product, price and pack is read from the database. */
async function resolve(db: Db, ctx: Ctx, draft: Draft, editing: Editing | null, today: string): Promise<Resolved> {
  const supplier = allowedSupplier(ctx, draft.supplierId, editing);
  if (editing && editing.po.supplier_id !== draft.supplierId) throw apiError(400, "The supplier of a saved purchase order can't be changed here.");
  for (const line of draft.lines) {
    const problem = draftLineProblem(line);
    if (problem) throw apiError(400, problem);
  }
  const savedDay = editing?.po.ready_for_delivery_at ? editing.po.ready_for_delivery_at.slice(0, 10) : null;
  const dayProblem = requestedDayProblem(draft.deliveryDay, today, savedDay);
  if (dayProblem) throw apiError(400, dayProblem);

  const catalogIds = [...new Set(draft.lines.flatMap((line) => (line.catalogItemId ? [line.catalogItemId] : [])))];
  const needsEstimate = draft.lines.some((line) => line.estimateItemId) || (!!draft.pack && draft.pack.estimateId !== editing?.po.source_estimate_id);
  const [products, packs] = await Promise.all([
    catalogIds.length ? db.from("catalog_items").select(PRODUCT_COLUMNS).in("id", catalogIds).eq("supplier_id", supplier.id).eq("is_active", true) : Promise.resolve({ data: [], error: null }),
    needsEstimate ? loadEstimatePacks(db, ctx.project.id, supplier.id) : Promise.resolve<EstimatePacks | null>(null),
  ]);
  if (products.error) throw products.error;
  const productById = new Map(((products.data ?? []) as unknown as CatalogProduct[]).map((row) => [row.id, row]));
  const estimateItems = new Map((packs?.packs ?? []).flatMap((pack) => pack.items).map((item) => [item.id, item]));

  if (draft.pack && draft.pack.estimateId !== editing?.po.source_estimate_id && draft.pack.estimateId !== packs?.estimateId) {
    throw apiError(409, "This estimate has changed. Go back and load the pack again.");
  }

  const lines: Resolved["lines"] = draft.lines.map((line) => {
    if (line.catalogItemId) {
      const product = productById.get(line.catalogItemId);
      if (!product) throw apiError(409, "One of the products is no longer in this supplier's catalog. Remove it and pick it again.");
      const packaging = productPackaging(product);
      const item = quantityLineItem(product, { byPackage: line.byPackage ?? packaging.hasBundle, count: line.count, lengthFt: line.lengthFt ?? 12, notes: line.note ?? "" }, {}, line.key);
      const out = productOut(product);
      return { key: line.key, item, product: { packageName: out.packageName, packageSize: out.packageSize } };
    }
    if (line.estimateItemId) {
      const source = estimateItems.get(line.estimateItemId);
      if (!source) throw apiError(409, "This estimate has changed. Go back and load the pack again.");
      return { key: line.key, item: withQuantity(packItemToLineItem(source, line.key), line), product: null };
    }
    const saved = editing?.items.get(line.lineId!);
    if (!saved) throw apiError(409, "One of these items is no longer on the purchase order. Reload it and try again.");
    return { key: line.key, item: withQuantity(saved, line), product: null };
  });

  // Tax follows the supplier's approved estimate; only a company that sees the prices may change it.
  const startingTax = editing ? (editing.po.sales_tax_percent ?? 0) : ((await approvedEstimateTax(db, ctx.project.id, supplier.id)) ?? 0);
  const taxPercent = ctx.hidePricing ? startingTax : (draft.taxPercent ?? startingTax);

  const data: POWizardV2Data = {
    project_id: ctx.project.id,
    sales_tax_percent: taxPercent,
    project_name: ctx.project.name,
    delivery_address: ctx.project.address ?? "",
    supplier_id: supplier.id,
    supplier_name: supplier.name,
    // An unchanged saved day keeps its exact moment; a new one is midday, so it reads the same across US time zones.
    requested_delivery_date: draft.deliveryDay
      ? draft.deliveryDay === savedDay
        ? new Date(editing!.po.ready_for_delivery_at!)
        : new Date(`${draft.deliveryDay}T18:00:00.000Z`)
      : null,
    delivery_window: "ANY",
    notes: draft.notes ?? "",
    line_items: lines.map((line) => line.item),
    source_estimate_id: draft.pack?.estimateId,
    source_pack_name: draft.pack?.name,
    pack_modified: draft.pack ? draft.packModified === true : false,
  };
  return { supplier, data, lines };
}

async function forDraft(db: Db, userId: string, id: string, editingId: string | undefined, site: string): Promise<{ ctx: Ctx; editing: Editing | null }> {
  if (editingId) {
    const editing = await editable(db, userId, editingId, site);
    return { ctx: editing.ctx, editing };
  }
  return { ctx: await context(db, userId, id), editing: null };
}

/** The items list and review for what the phone holds so far; nothing is saved. */
export async function previewPurchaseOrder(db: Db, userId: string, input: { id: string; editing?: string | undefined } & Draft, site: string, now: Date): Promise<Preview> {
  const { ctx, editing } = await forDraft(db, userId, input.id, input.editing, site);
  const resolved = await resolve(db, ctx, input, editing, now.toISOString().slice(0, 10));
  const totals = poDraftTotals(resolved.data.line_items, resolved.data.sales_tax_percent);
  return {
    supplier: resolved.supplier.name,
    delivery: deliveryText(input.deliveryDay),
    pack: resolved.data.source_pack_name ?? null,
    lines: resolved.lines.map((line) => previewLine(line.key, line.item, ctx.hidePricing, line.product)),
    totals: ctx.hidePricing
      ? null
      : { estimate: totals.estimateSubtotal, additional: totals.additionalSubtotal, subtotal: totals.subtotal, taxPercent: totals.taxPercent, tax: totals.taxAmount, total: totals.grandTotal, unpriced: totals.unpricedCount },
    summary: previewSummary(resolved.lines.length, totals, ctx.hidePricing),
  };
}

/** A database refusal in plain words; anything else is passed on. */
function saveFailure(error: unknown): unknown {
  if (error instanceof ApiRouteError) return error;
  if (error && typeof error === "object" && "code" in error) return refusal(error as { code?: string; message?: string });
  if (error instanceof Error && /product code/.test(error.message)) return apiError(409, error.message);
  return error;
}

/** A day behind UTC is still today somewhere in the country; only clearly past days are refused. */
const earliestDay = (now: Date) => new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);

/** Creates the draft purchase order through the website's own save, then sends it when asked. */
export async function createPurchaseOrder(db: Db, userId: string, input: { id: string; send?: boolean | undefined } & Draft, site: string, now: Date): Promise<Saved> {
  const ctx = await context(db, userId, input.id);
  if (!ctx.canCreate) throw apiError(403, ctx.blocked ?? "Your account can't create purchase orders.");
  if (input.lines.length === 0) throw apiError(400, "Add at least one item first.");
  const resolved = await resolve(db, ctx, input, null, earliestDay(now));

  const owner = await resolvePricingOwnerOrgId(db, ctx.project.id, ctx.orgId);
  const pricingOwnerOrgId = ctx.isSupplier ? ctx.buyerOrgId || owner : owner;
  let created: Awaited<ReturnType<typeof createPurchaseOrderWith>>;
  try {
    created = await createPurchaseOrderWith(db, { orgId: ctx.orgId, pricingOwnerOrgId, data: resolved.data });
  } catch (error) {
    throw saveFailure(error);
  }
  const { newPO, poNumber } = created;
  if (!input.send) return { id: newPO.id, number: poNumber, message: `PO ${poNumber} created`, sent: false };

  // Sending follows the purchase order page's own button, so approval routing and the supplier's email are its rules.
  try {
    const sent = await actOnPurchaseOrder(db, userId, { id: newPO.id, action: "submit" }, site, now);
    return { id: newPO.id, number: poNumber, message: `PO ${sent.message}`, sent: true };
  } catch (error) {
    if (error instanceof ApiRouteError) {
      const why = /email/i.test(error.message) ? "Enter the supplier's email on the purchase order to send it." : "It wasn't sent — open it to send it.";
      return { id: newPO.id, number: poNumber, message: `PO ${poNumber} created. ${why}`, sent: false };
    }
    throw error;
  }
}

/** Saves an edited draft purchase order through the website's own save. */
export async function updatePurchaseOrder(db: Db, userId: string, input: { id: string } & Draft, site: string, now: Date): Promise<Saved> {
  const editing = await editable(db, userId, input.id, site);
  if (input.lines.length === 0) throw apiError(400, "A purchase order needs at least one item. Delete it instead if it's no longer needed.");
  const resolved = await resolve(db, editing.ctx, input, editing, earliestDay(now));
  try {
    await updatePurchaseOrderWith(db, { po: editing.po, data: resolved.data });
  } catch (error) {
    throw saveFailure(error);
  }
  return { id: editing.po.id, number: editing.po.po_number, message: `PO ${editing.po.po_number} updated`, sent: false };
}
