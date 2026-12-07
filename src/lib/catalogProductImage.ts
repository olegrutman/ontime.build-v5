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
const productMappings: Record<string, { dimension: string; image: string }> = { ...mappings, ...batch2Mappings };
const normalizeDimension = (value: string | null) => value?.replace(/[″"'’\s]/g, '').replace(/[×X]/g, 'x');

// The uploaded mapping uses Ontime SKUs, not legacy supplier-code aliases.
export function uploadedCatalogImage(product: Pick<CatalogProduct, 'supplier_sku' | 'category' | 'dimension'>): string | null {
  const mapping = productMappings[product.supplier_sku];
  if (!mapping || product.category !== 'FramingLumber') return null;
  if (normalizeDimension(product.dimension) !== normalizeDimension(mapping.dimension)) return null;
  return images[mapping.image]?.url ?? null;
}