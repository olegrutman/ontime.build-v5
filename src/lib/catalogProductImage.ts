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

const images: Record<string, { url: string }> = {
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
type ImageMapping = { image: string; category?: string; dimension?: string; size?: string };
const productMappings: Record<string, ImageMapping> = { ...mappings, ...batch2Mappings, ...batch3Mappings };
const normalizeDimension = (value: string | null | undefined) => value?.replace(/[″"'’\s]/g, '').replace(/[×X]/g, 'x');

// The uploaded mapping uses Ontime SKUs, not legacy supplier-code aliases.
// Each entry is guarded by its catalog category and by its dimension, or by the size in the product name when the catalog has no dimension.
export function uploadedCatalogImage(product: Pick<CatalogProduct, 'supplier_sku' | 'category' | 'dimension'> & { name?: string | null }): string | null {
  const mapping = productMappings[product.supplier_sku];
  if (!mapping || product.category !== (mapping.category ?? 'FramingLumber')) return null;
  if (mapping.size) {
    if (!product.name?.includes(mapping.size)) return null;
  } else if (normalizeDimension(product.dimension) !== normalizeDimension(mapping.dimension)) return null;
  return images[mapping.image]?.url ?? null;
}
