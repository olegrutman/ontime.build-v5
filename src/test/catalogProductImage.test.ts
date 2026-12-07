import { describe, expect, it } from 'vitest';
import batch2 from '@/data/catalogBatch2Images.json';
import timberSquare from '@/assets/catalog-batch2-timber_rough_square.webp.asset.json';
import tongueGroove from '@/assets/catalog-batch2-cedar_tongue_groove.webp.asset.json';
import mappings from '@/data/catalogBatch1Images.json';
import { uploadedCatalogImage } from '@/lib/catalogProductImage';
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
});
