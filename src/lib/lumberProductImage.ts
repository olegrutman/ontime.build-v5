import type { CatalogProduct } from '@/types/poWizardV2';

// Match explicit nominal dimensions only; names alone may describe accessories.
export function isTwoByFourLumber(product: Pick<CatalogProduct, 'category' | 'dimension'>): boolean {
  if (product.category !== 'FramingLumber') return false;
  const dimension = product.dimension?.replace(/[″"'’\s]/g, '').replace(/[×X]/g, 'x');
  return Boolean(dimension && /^2x4(?:$|x\d)/.test(dimension));
}