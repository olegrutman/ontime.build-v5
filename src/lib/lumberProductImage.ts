import type { CatalogProduct } from '@/types/poWizardV2';

export type LumberImageProfile = '2x4' | '2x6' | '2x8';

// Match explicit nominal dimensions only; names alone may describe accessories.
export function lumberImageProfile(product: Pick<CatalogProduct, 'category' | 'dimension'>): LumberImageProfile | null {
  if (product.category !== 'FramingLumber') return null;
  const dimension = product.dimension?.replace(/[″"'’\s]/g, '').replace(/[×X]/g, 'x');
  const profile = dimension?.match(/^(2x[468])(?:$|x\d)/)?.[1];
  return profile === '2x4' || profile === '2x6' || profile === '2x8' ? profile : null;
}

export function isTwoByFourLumber(product: Pick<CatalogProduct, 'category' | 'dimension'>): boolean {
  return lumberImageProfile(product) === '2x4';
}