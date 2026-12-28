import type { CatalogProduct } from '@/types/poWizardV2';
import mappings from '@/data/catalogBatch1Images.json';
import treated2x4 from '@/assets/catalog-batch1-treated_2x4.webp.asset.json';
import treated2x6 from '@/assets/catalog-batch1-treated_2x6.webp.asset.json';
import treated4x4 from '@/assets/catalog-batch1-treated_4x4.webp.asset.json';
import treated6x6 from '@/assets/catalog-batch1-treated_6x6.webp.asset.json';
import treatedWide from '@/assets/catalog-batch1-treated_wide_board.webp.asset.json';
import untreated2x4 from '@/assets/catalog-batch1-untreated_2x4.webp.asset.json';
import untreated2x6 from '@/assets/catalog-batch1-untreated_2x6.webp.asset.json';
import untreated2x8 from '@/assets/catalog-batch1-untreated_2x8.webp.asset.json';
import untreated2x10 from '@/assets/catalog-batch1-untreated_2x10.webp.asset.json';
import untreated2x12 from '@/assets/catalog-batch1-untreated_2x12.webp.asset.json';
import batch2Mappings from '@/data/catalogBatch2Images.json';
import b2_cedar_rough from '@/assets/catalog-batch2-cedar_rough.webp.asset.json';
import b2_cedar_thick from '@/assets/catalog-batch2-cedar_thick.webp.asset.json';
import b2_cedar_thin from '@/assets/catalog-batch2-cedar_thin.webp.asset.json';
import b2_cedar_tongue_groove from '@/assets/catalog-batch2-cedar_tongue_groove.webp.asset.json';
import b2_hemlock_finish from '@/assets/catalog-batch2-hemlock_finish.webp.asset.json';
import b2_timber_rough_rectangular from '@/assets/catalog-batch2-timber_rough_rectangular.webp.asset.json';
import b2_timber_rough_square from '@/assets/catalog-batch2-timber_rough_square.webp.asset.json';
import b2_timber_surfaced_rectangular from '@/assets/catalog-batch2-timber_surfaced_rectangular.webp.asset.json';
import b2_timber_surfaced_square from '@/assets/catalog-batch2-timber_surfaced_square.webp.asset.json';
import batch3Mappings from '@/data/catalogBatch3Images.json';
import b3_glulam_deep from '@/assets/catalog-batch3-glulam_deep.webp.asset.json';
import b3_glulam_medium from '@/assets/catalog-batch3-glulam_medium.webp.asset.json';
import b3_glulam_shallow from '@/assets/catalog-batch3-glulam_shallow.webp.asset.json';
import b3_hardboard from '@/assets/catalog-batch3-hardboard.webp.asset.json';
import b3_ijoist_deep from '@/assets/catalog-batch3-ijoist_deep.webp.asset.json';
import b3_lsl_deep from '@/assets/catalog-batch3-lsl_deep.webp.asset.json';
import b3_lsl_shallow from '@/assets/catalog-batch3-lsl_shallow.webp.asset.json';
import b3_lvl_deep from '@/assets/catalog-batch3-lvl_deep.webp.asset.json';
import b3_lvl_shallow from '@/assets/catalog-batch3-lvl_shallow.webp.asset.json';
import b3_osb from '@/assets/catalog-batch3-osb.webp.asset.json';
import b3_plywood from '@/assets/catalog-batch3-plywood.webp.asset.json';
import b3_rim_board from '@/assets/catalog-batch3-rim_board.webp.asset.json';
import b3_tg_osb from '@/assets/catalog-batch3-tg_osb.webp.asset.json';
import b3_tg_plywood from '@/assets/catalog-batch3-tg_plywood.webp.asset.json';
import b3_zip_green from '@/assets/catalog-batch3-zip_green.webp.asset.json';
import batch4Mappings from '@/data/catalogBatch4Images.json';
import b4_auburn_board from '@/assets/catalog-batch4-auburn_board.webp.asset.json';
import b4_dark_brown_board from '@/assets/catalog-batch4-dark_brown_board.webp.asset.json';
import b4_fascia from '@/assets/catalog-batch4-fascia.webp.asset.json';
import b4_gold_board from '@/assets/catalog-batch4-gold_board.webp.asset.json';
import b4_gray_board from '@/assets/catalog-batch4-gray_board.webp.asset.json';
import b4_green_board from '@/assets/catalog-batch4-green_board.webp.asset.json';
import b4_narrow_board from '@/assets/catalog-batch4-narrow_board.webp.asset.json';
import b4_post_cap from '@/assets/catalog-batch4-post_cap.webp.asset.json';
import b4_post_skirt from '@/assets/catalog-batch4-post_skirt.webp.asset.json';
import b4_post_sleeve from '@/assets/catalog-batch4-post_sleeve.webp.asset.json';
import b4_primed_baluster from '@/assets/catalog-batch4-primed_baluster.webp.asset.json';
import b4_red_board from '@/assets/catalog-batch4-red_board.webp.asset.json';
import b4_tan_board from '@/assets/catalog-batch4-tan_board.webp.asset.json';
import b4_thick_board from '@/assets/catalog-batch4-thick_board.webp.asset.json';
import b4_weathered_board from '@/assets/catalog-batch4-weathered_board.webp.asset.json';
import batch5Mappings from '@/data/catalogBatch5Images.json';
import b5_engineered_wood_textured_lap from '@/assets/catalog-batch5-engineered_wood_textured_lap.webp.asset.json';
import b5_fiber_cement_textured_lap from '@/assets/catalog-batch5-fiber_cement_textured_lap.webp.asset.json';
import b5_primed_combed_wood_trim from '@/assets/catalog-batch5-primed_combed_wood_trim.webp.asset.json';
import batch6Mappings from '@/data/catalogBatch6Images.json';
import exactHardwareMappings from '@/data/catalogHardwareExact.json';
import { hardwareExactImages } from '@/lib/catalogHardwareExactAssets';
import b6_anchor_hold_down from '@/assets/catalog-batch6-anchor-hold-down.webp.asset.json';
import b6_bracket_plate_clip from '@/assets/catalog-batch6-bracket-plate-clip.webp.asset.json';
import b6_column_connector from '@/assets/catalog-batch6-column-connector.webp.asset.json';
import b6_concrete_screw from '@/assets/catalog-batch6-concrete-screw.webp.asset.json';
import b6_framing_angle from '@/assets/catalog-batch6-framing-angle.webp.asset.json';
import b6_hanger from '@/assets/catalog-batch6-hanger.webp.asset.json';
import b6_heavy_hanger from '@/assets/catalog-batch6-heavy-hanger.webp.asset.json';
import b6_hold_down from '@/assets/catalog-batch6-hold-down.webp.asset.json';
import b6_ornamental_l from '@/assets/catalog-batch6-ornamental-l.webp.asset.json';
import b6_ornamental_t from '@/assets/catalog-batch6-ornamental-t.webp.asset.json';
import b6_post_base_cap from '@/assets/catalog-batch6-post-base-cap.webp.asset.json';
import b6_protective_plate from '@/assets/catalog-batch6-protective-plate.webp.asset.json';
import b6_structural_strap from '@/assets/catalog-batch6-structural-strap.webp.asset.json';
import b6_tie_strap from '@/assets/catalog-batch6-tie-strap.webp.asset.json';
import b6_top_flange_hanger from '@/assets/catalog-batch6-top-flange-hanger.webp.asset.json';
import b6_truss_hanger from '@/assets/catalog-batch6-truss-hanger.webp.asset.json';
import b6_twist_tie from '@/assets/catalog-batch6-twist-tie.webp.asset.json';
import b6_wall_brace from '@/assets/catalog-batch6-wall-brace.webp.asset.json';
import batch7Mappings from '@/data/catalogBatch7Images.json';
import b7_adjustable_column_3_5in from '@/assets/catalog-batch7-adjustable-column-3-5in.webp.asset.json';
import b7_adjustable_column_3in from '@/assets/catalog-batch7-adjustable-column-3in.webp.asset.json';
import b7_adjustable_column_4in from '@/assets/catalog-batch7-adjustable-column-4in.webp.asset.json';
import b7_adjustable_column_5in from '@/assets/catalog-batch7-adjustable-column-5in.webp.asset.json';
import b7_steel_angle from '@/assets/catalog-batch7-steel-angle.webp.asset.json';
import b7_wide_flange_w12 from '@/assets/catalog-batch7-wide-flange-w12.webp.asset.json';
import b7_wide_flange_w14 from '@/assets/catalog-batch7-wide-flange-w14.webp.asset.json';
import b7_wide_flange_w16 from '@/assets/catalog-batch7-wide-flange-w16.webp.asset.json';
import b7_wide_flange_w18 from '@/assets/catalog-batch7-wide-flange-w18.webp.asset.json';
import b7_wide_flange_w21 from '@/assets/catalog-batch7-wide-flange-w21.webp.asset.json';

const images: Record<string, { url: string }> = {
  ...hardwareExactImages,
  'treated_2x4.webp': treated2x4,
  'treated_2x6.webp': treated2x6,
  'treated_4x4.webp': treated4x4,
  'treated_6x6.webp': treated6x6,
  'treated_wide_board.webp': treatedWide,
  'untreated_2x4.webp': untreated2x4,
  'untreated_2x6.webp': untreated2x6,
  'untreated_2x8.webp': untreated2x8,
  'untreated_2x10.webp': untreated2x10,
  'untreated_2x12.webp': untreated2x12,
  'b4/auburn_board.webp': b4_auburn_board,
  'b4/dark_brown_board.webp': b4_dark_brown_board,
  'b4/fascia.webp': b4_fascia,
  'b4/gold_board.webp': b4_gold_board,
  'b4/gray_board.webp': b4_gray_board,
  'b4/green_board.webp': b4_green_board,
  'b4/narrow_board.webp': b4_narrow_board,
  'b4/post_cap.webp': b4_post_cap,
  'b4/post_skirt.webp': b4_post_skirt,
  'b4/post_sleeve.webp': b4_post_sleeve,
  'b4/primed_baluster.webp': b4_primed_baluster,
  'b4/red_board.webp': b4_red_board,
  'b4/tan_board.webp': b4_tan_board,
  'b4/thick_board.webp': b4_thick_board,
  'b4/weathered_board.webp': b4_weathered_board,
  'b5/engineered_wood_textured_lap.webp': b5_engineered_wood_textured_lap,
  'b5/fiber_cement_textured_lap.webp': b5_fiber_cement_textured_lap,
  'b5/primed_combed_wood_trim.webp': b5_primed_combed_wood_trim,
  'b6/anchor-hold-down.webp': b6_anchor_hold_down,
  'b6/bracket-plate-clip.webp': b6_bracket_plate_clip,
  'b6/column-connector.webp': b6_column_connector,
  'b6/concrete-screw.webp': b6_concrete_screw,
  'b6/framing-angle.webp': b6_framing_angle,
  'b6/hanger.webp': b6_hanger,
  'b6/heavy-hanger.webp': b6_heavy_hanger,
  'b6/hold-down.webp': b6_hold_down,
  'b6/ornamental-l.webp': b6_ornamental_l,
  'b6/ornamental-t.webp': b6_ornamental_t,
  'b6/post-base-cap.webp': b6_post_base_cap,
  'b6/protective-plate.webp': b6_protective_plate,
  'b6/structural-strap.webp': b6_structural_strap,
  'b6/tie-strap.webp': b6_tie_strap,
  'b6/top-flange-hanger.webp': b6_top_flange_hanger,
  'b6/truss-hanger.webp': b6_truss_hanger,
  'b6/twist-tie.webp': b6_twist_tie,
  'b6/wall-brace.webp': b6_wall_brace,
  'b7/adjustable-column-3-5in.webp': b7_adjustable_column_3_5in,
  'b7/adjustable-column-3in.webp': b7_adjustable_column_3in,
  'b7/adjustable-column-4in.webp': b7_adjustable_column_4in,
  'b7/adjustable-column-5in.webp': b7_adjustable_column_5in,
  'b7/steel-angle.webp': b7_steel_angle,
  'b7/wide-flange-w12.webp': b7_wide_flange_w12,
  'b7/wide-flange-w14.webp': b7_wide_flange_w14,
  'b7/wide-flange-w16.webp': b7_wide_flange_w16,
  'b7/wide-flange-w18.webp': b7_wide_flange_w18,
  'b7/wide-flange-w21.webp': b7_wide_flange_w21,
  'glulam_deep.webp': b3_glulam_deep,
  'glulam_medium.webp': b3_glulam_medium,
  'glulam_shallow.webp': b3_glulam_shallow,
  'hardboard.webp': b3_hardboard,
  'ijoist_deep.webp': b3_ijoist_deep,
  'lsl_deep.webp': b3_lsl_deep,
  'lsl_shallow.webp': b3_lsl_shallow,
  'lvl_deep.webp': b3_lvl_deep,
  'lvl_shallow.webp': b3_lvl_shallow,
  'osb.webp': b3_osb,
  'plywood.webp': b3_plywood,
  'rim_board.webp': b3_rim_board,
  'tg_osb.webp': b3_tg_osb,
  'tg_plywood.webp': b3_tg_plywood,
  'zip_green.webp': b3_zip_green,
  'cedar_rough.webp': b2_cedar_rough,
  'cedar_thick.webp': b2_cedar_thick,
  'cedar_thin.webp': b2_cedar_thin,
  'cedar_tongue_groove.webp': b2_cedar_tongue_groove,
  'hemlock_finish.webp': b2_hemlock_finish,
  'timber_rough_rectangular.webp': b2_timber_rough_rectangular,
  'timber_rough_square.webp': b2_timber_rough_square,
  'timber_surfaced_rectangular.webp': b2_timber_surfaced_rectangular,
  'timber_surfaced_square.webp': b2_timber_surfaced_square,
};
type ImageMapping = { image: string; category?: string | undefined; dimension?: string | undefined; size?: string | undefined; representativeOnly?: boolean | undefined; label?: string | undefined };
type CatalogImageProduct = Pick<CatalogProduct, 'supplier_sku' | 'category' | 'dimension'> & { name?: string | null | undefined };
export const STRUCTURAL_STEEL_IMAGE_LABEL = 'Illustration only — actual dimensions and model may differ';
const productMappings: Record<string, ImageMapping> = {
  ...mappings, ...batch2Mappings, ...batch3Mappings,
  ...Object.fromEntries(Object.entries(batch4Mappings).map(([sku, m]) => [sku, { ...m, image: `b4/${m.image}` }])),
  ...Object.fromEntries(Object.entries(batch5Mappings).map(([sku, m]) => [sku, { ...m, image: `b5/${m.image}` }])),
  ...Object.fromEntries(Object.entries(batch6Mappings).map(([sku, m]) => [sku, { ...m, image: `b6/${m.image}`, representativeOnly: true }])),
  ...exactHardwareMappings,
  ...Object.fromEntries(Object.entries(batch7Mappings).map(([sku, m]) => [sku, { ...m, image: `b7/${m.image}`, representativeOnly: true, label: STRUCTURAL_STEEL_IMAGE_LABEL }])),
};
const normalizeDimension = (value: string | null | undefined) => value?.replace(/[″"'’\s]/g, '').replace(/[×X]/g, 'x');

export const REPRESENTATIVE_CATALOG_IMAGE_LABEL = 'Illustration only — actual model may differ';

// The uploaded mapping uses Ontime SKUs, not legacy supplier-code aliases.
// Each entry is guarded by its catalog category and by its dimension, or by the size in the product name when the catalog has no dimension.
function resolveUploadedCatalogImage(product: CatalogImageProduct): { url: string; label: string | null } | null {
  const mapping = productMappings[product.supplier_sku];
  if (!mapping || product.category !== (mapping.category ?? 'FramingLumber')) return null;
  if (mapping.size) {
    if (!product.name?.includes(mapping.size)) return null;
  } else if (normalizeDimension(product.dimension) !== normalizeDimension(mapping.dimension)) return null;
  const url = images[mapping.image]?.url;
  return url ? { url, label: mapping.representativeOnly === true ? mapping.label ?? REPRESENTATIVE_CATALOG_IMAGE_LABEL : null } : null;
}

export function uploadedCatalogImage(product: CatalogImageProduct): string | null {
  return resolveUploadedCatalogImage(product)?.url ?? null;
}

export function uploadedCatalogImageLabel(product: CatalogImageProduct): string | null {
  return resolveUploadedCatalogImage(product)?.label ?? null;
}
