import { describe, expect, it } from 'vitest';
import batch2 from '@/data/catalogBatch2Images.json';
import timberSquare from '@/assets/catalog-batch2-timber_rough_square.webp.asset.json';
import tongueGroove from '@/assets/catalog-batch2-cedar_tongue_groove.webp.asset.json';
import batch3 from '@/data/catalogBatch3Images.json';
import ijoist from '@/assets/catalog-batch3-ijoist_deep.webp.asset.json';
import zip from '@/assets/catalog-batch3-zip_green.webp.asset.json';
import batch4 from '@/data/catalogBatch4Images.json';
import grayBoard from '@/assets/catalog-batch4-gray_board.webp.asset.json';
import redBoard from '@/assets/catalog-batch4-red_board.webp.asset.json';
import batch5 from '@/data/catalogBatch5Images.json';
import fiberCement from '@/assets/catalog-batch5-fiber_cement_textured_lap.webp.asset.json';
import engineeredLap from '@/assets/catalog-batch5-engineered_wood_textured_lap.webp.asset.json';
import primedTrim from '@/assets/catalog-batch5-primed_combed_wood_trim.webp.asset.json';
import batch6 from '@/data/catalogBatch6Images.json';
import batch7 from '@/data/catalogBatch7Images.json';
import beamW12 from '@/assets/catalog-batch7-wide-flange-w12.webp.asset.json';
import beamW21 from '@/assets/catalog-batch7-wide-flange-w21.webp.asset.json';
import column5 from '@/assets/catalog-batch7-adjustable-column-5in.webp.asset.json';
import exactHardware from '@/data/catalogHardwareExact.json';
import hanger from '@/assets/catalog-batch6-hanger.webp.asset.json';
import concreteScrew from '@/assets/catalog-batch6-concrete-screw.webp.asset.json';
import mappings from '@/data/catalogBatch1Images.json';
import { REPRESENTATIVE_CATALOG_IMAGE_LABEL, STRUCTURAL_STEEL_IMAGE_LABEL, uploadedCatalogImage, uploadedCatalogImageLabel } from '@/lib/catalogProductImage';
import untreated2x4 from '@/assets/catalog-batch1-untreated_2x4.webp.asset.json';
import treated2x4 from '@/assets/catalog-batch1-treated_2x4.webp.asset.json';

describe('uploaded catalog image assignment', () => {
  it('includes exactly the 138 supplied mapped products', () => {
    expect(Object.keys(mappings)).toHaveLength(138);
  });
  it.each(Object.entries(mappings))('resolves supplied product %s', (supplier_sku, mapping) => {
    expect(uploadedCatalogImage({ supplier_sku, category: 'FramingLumber', dimension: mapping.dimension })).toEqual(expect.stringContaining('/__l5e/assets-v1/'));
  });
  it('uses the supplied untreated image for OTB-00280', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00280', category: 'FramingLumber', dimension: '2 x 4' })).toBe(untreated2x4.url);
  });
  it('keeps treated and untreated product mappings separate', () => {
    const treated = Object.entries(mappings).find(([, mapping]) => mapping.image === 'treated_2x4.webp');
    expect(treated).toBeDefined();
    if (!treated) return;
    expect(uploadedCatalogImage({ supplier_sku: treated[0], category: 'FramingLumber', dimension: treated[1].dimension })).toBe(treated2x4.url);
    expect(treated2x4.url).not.toBe(untreated2x4.url);
  });
  it.each(['OTB-00451', 'OTB-00452', '24104DF', 'unknown'])('leaves unmapped product %s unchanged', supplier_sku => {
    expect(uploadedCatalogImage({ supplier_sku, category: 'FramingLumber', dimension: '2×4' })).toBeNull();
  });
  it('rejects a changed product dimension', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00280', category: 'FramingLumber', dimension: '2×6' })).toBeNull();
  });
  it('does not give hardware a lumber image', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00280', category: 'Hardware', dimension: '2×4' })).toBeNull();
  });
  it('includes the 292 fitting Batch 2 products', () => {
    expect(Object.keys(batch2)).toHaveLength(292);
  });
  it.each(Object.entries(batch2))('resolves Batch 2 product %s', (supplier_sku, mapping) => {
    expect(uploadedCatalogImage({ supplier_sku, category: 'FramingLumber', dimension: mapping.dimension })).toEqual(expect.stringContaining('/__l5e/assets-v1/'));
  });
  it('shows rough square timber for a rough-sawn 6×6 and tongue-and-groove only for the T&G cedar', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00370', category: 'FramingLumber', dimension: '6×6' })).toBe(timberSquare.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00130', category: 'FramingLumber', dimension: '1×6' })).toBe(tongueGroove.url);
  });
  it.each(['OTB-00186', 'OTB-00187', 'OTB-00236', 'OTB-00243', 'OTB-00249'])('leaves square cedar post %s without a flat-board picture', supplier_sku => {
    expect(uploadedCatalogImage({ supplier_sku, category: 'FramingLumber', dimension: '6×6' })).toBeNull();
  });
  it('includes the 88 Batch 3 products that came with a picture', () => {
    expect(Object.keys(batch3)).toHaveLength(88);
  });
  it.each(Object.entries(batch3 as Record<string, { category: string; image: string; dimension?: string | undefined; size?: string | undefined }>))('resolves Batch 3 product %s', (supplier_sku, mapping) => {
    expect(uploadedCatalogImage({ supplier_sku, category: mapping.category, dimension: mapping.dimension ?? null, name: `Product — ${mapping.size ?? ''}` })).toEqual(expect.stringContaining('/__l5e/assets-v1/'));
  });
  it('gives an I-joist the I-joist picture and a ZIP panel the green panel', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00504', category: 'Engineered', dimension: null, name: 'Engineered I-joist — 2-1/16×11-7/8 — R4001178' })).toBe(ijoist.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01605', category: 'Sheathing', dimension: '4 ft. x 8 ft.' })).toBe(zip.url);
  });
  it.each(['OTB-01593', 'OTB-01597', 'OTB-01601', 'OTB-01603', 'OTB-01607'])('leaves specialty panel %s without a picture', supplier_sku => {
    expect(uploadedCatalogImage({ supplier_sku, category: 'Sheathing', dimension: '4 ft. x 8 ft.' })).toBeNull();
  });
  it('rejects an engineered product whose listed size changed', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00504', category: 'Engineered', dimension: null, name: 'Engineered I-joist — 2-1/16×14' })).toBeNull();
  });
  it('does not show an engineered picture under another category', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00504', category: 'FramingLumber', dimension: null, name: 'Engineered I-joist — 2-1/16×11-7/8' })).toBeNull();
  });
  it('includes the 37 Batch 4 decking products that came with a picture', () => {
    expect(Object.keys(batch4)).toHaveLength(37);
  });
  it.each(Object.entries(batch4))('resolves Batch 4 product %s', (supplier_sku, mapping) => {
    expect(uploadedCatalogImage({ supplier_sku, category: mapping.category, dimension: mapping.dimension })).toEqual(expect.stringContaining('/__l5e/assets-v1/'));
  });
  it('keeps deck colours separate: Cape Cod Gray is gray and Redwood is red', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00007', category: 'Decking', dimension: '15/16×5-1/2' })).toBe(grayBoard.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00009', category: 'Decking', dimension: '15/16×5-1/2' })).toBe(redBoard.url);
  });
  it.each(['OTB-00002', 'OTB-00003', 'OTB-00035'])('leaves decking product %s awaiting a colour reference without a picture', supplier_sku => {
    expect(uploadedCatalogImage({ supplier_sku, category: 'Decking', dimension: '1/2×11-7/8' })).toBeNull();
  });
  it('includes all 115 Batch 5 siding and trim products', () => {
    expect(Object.keys(batch5)).toHaveLength(115);
  });
  it.each(Object.entries(batch5))('resolves Batch 5 product %s', (supplier_sku, mapping) => {
    expect(uploadedCatalogImage({ supplier_sku, category: mapping.category, dimension: mapping.dimension })).toEqual(expect.stringContaining('/__l5e/assets-v1/'));
  });
  it('keeps fiber cement lap, engineered wood lap and primed trim on their own pictures', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01682', category: 'Exterior', dimension: '5-1/4 in.' })).toBe(fiberCement.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00633', category: 'Exterior', dimension: '7/16×12' })).toBe(engineeredLap.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00455', category: 'Exterior', dimension: '2×10' })).toBe(primedTrim.url);
  });
  it('gives look-alike pictures to the products that came without one, as the owner chose', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01677', category: 'Exterior', dimension: '16 in. x 48 in.' })).toBe(fiberCement.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01742', category: 'Exterior', dimension: '4/4 in. x 11-1/4 in.' })).toBe(primedTrim.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00641', category: 'Exterior', dimension: '3/8×16' })).toBe(engineeredLap.url);
  });
  it('still leaves an Exterior product outside the batch without a picture', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00659', category: 'Exterior', dimension: '10×125' })).toBeNull();
  });
  it('includes all 807 Batch 6 structural hardware products', () => {
    expect(Object.keys(batch6)).toHaveLength(807);
  });
  it.each(Object.entries(batch6 as Record<string, { category: string; image: string; dimension?: string | undefined }>))('resolves Batch 6 product %s with either an exact photo or its persistent illustration warning', (supplier_sku, mapping) => {
    const product = { supplier_sku, category: mapping.category, dimension: mapping.dimension ?? null };
    expect(uploadedCatalogImage(product)).toEqual(expect.stringContaining('/__l5e/assets-v1/'));
    expect(uploadedCatalogImageLabel(product)).toBe(supplier_sku in exactHardware ? null : REPRESENTATIVE_CATALOG_IMAGE_LABEL);
  });
  it('includes exactly 417 exact model-labeled manufacturer photo mappings', () => {
    expect(Object.keys(exactHardware)).toHaveLength(417);
  });
  it.each(Object.entries(exactHardware as Record<string, { category: string; dimension?: string | undefined; sourcePage: string; sourceImage: string }>))('uses the verified manufacturer photo for %s without an illustration warning', (supplier_sku, mapping) => {
    const product = { supplier_sku, category: mapping.category, dimension: mapping.dimension ?? null };
    expect(uploadedCatalogImage(product)).toEqual(expect.stringContaining('/__l5e/assets-v1/'));
    expect(uploadedCatalogImageLabel(product)).toBeNull();
    expect(mapping.sourcePage).toMatch(/^https:\/\/www\.strongtie\.com\//);
    expect(mapping.sourceImage).toMatch(/^https:\/\/ssttoolbox\.widen\.net\//);
    expect(mapping.sourceImage).toContain('ProdPho');
  });
  it('removes the illustration warning from NS1 only when its exact category and size still match', () => {
    const exact = { supplier_sku: 'OTB-00686', category: 'Hardware', dimension: '1-1/2 × 3 in' };
    expect(uploadedCatalogImageLabel(exact)).toBeNull();
    expect(uploadedCatalogImage(exact)).toEqual(expect.stringContaining('/__l5e/assets-v1/'));
    expect(uploadedCatalogImage({ ...exact, dimension: '1-1/2 × 6 in' })).toBeNull();
  });
  it('keeps joist hangers and concrete screws on their own category illustrations', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01014', category: 'Hardware', dimension: null })).toBe(hanger.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00721', category: 'Hardware', dimension: '1/4 in' })).toBe(concreteScrew.url);
  });
  it('rejects a hardware illustration when its category or listed dimension changes', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00686', category: 'FramingLumber', dimension: '1-1/2 × 3 in' })).toBeNull();
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-00686', category: 'Hardware', dimension: '1-1/2 × 6 in' })).toBeNull();
    expect(uploadedCatalogImageLabel({ supplier_sku: 'OTB-00686', category: 'Hardware', dimension: '1-1/2 × 6 in' })).toBeNull();
  });
  it('does not add the hardware warning to earlier exact-product batches', () => {
    expect(uploadedCatalogImageLabel({ supplier_sku: 'OTB-00280', category: 'FramingLumber', dimension: '2×4' })).toBeNull();
  });
  it('includes all 64 Batch 7 structural steel products', () => {
    expect(Object.keys(batch7)).toHaveLength(64);
  });
  it.each(Object.entries(batch7 as Record<string, { category: string; image: string; dimension?: string | undefined; size?: string | undefined }>))('shows the Batch 7 illustration for %s with the dimensions warning', (supplier_sku, mapping) => {
    const product = { supplier_sku, category: mapping.category, dimension: mapping.dimension ?? null, name: mapping.size ? `Steel wide-flange beam — ${mapping.size}` : null };
    expect(uploadedCatalogImage(product)).toEqual(expect.stringContaining('/__l5e/assets-v1/'));
    expect(uploadedCatalogImageLabel(product)).toBe(STRUCTURAL_STEEL_IMAGE_LABEL);
  });
  it('keeps each beam depth and column diameter on its own illustration', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01622', category: 'Structural', dimension: null, name: 'Steel wide-flange beam — W12×45' })).toBe(beamW12.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01665', category: 'Structural', dimension: null, name: 'Steel wide-flange beam — W21×101' })).toBe(beamW21.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01619', category: 'Structural', dimension: '5"' })).toBe(column5.url);
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01613', category: 'Structural', dimension: '3"' })).not.toBe(column5.url);
  });
  it('rejects a steel illustration when the beam size, column diameter or category changes', () => {
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01622', category: 'Structural', dimension: null, name: 'Steel wide-flange beam — W14×45' })).toBeNull();
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01619', category: 'Structural', dimension: '4"' })).toBeNull();
    expect(uploadedCatalogImage({ supplier_sku: 'OTB-01619', category: 'Hardware', dimension: '5"' })).toBeNull();
    expect(uploadedCatalogImageLabel({ supplier_sku: 'OTB-01619', category: 'Hardware', dimension: '5"' })).toBeNull();
  });
});
