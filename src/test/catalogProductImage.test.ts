import { describe, expect, it } from 'vitest';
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
});