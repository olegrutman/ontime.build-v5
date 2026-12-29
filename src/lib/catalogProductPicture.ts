import twoByFourImage from '@/assets/lumber-2x4-studio.webp.asset.json';
import twoBySixImage from '@/assets/lumber-2x6-studio.webp.asset.json';
import twoByEightImage from '@/assets/lumber-2x8-studio.webp.asset.json';
import { uploadedCatalogImage, uploadedCatalogImageLabel } from '@/lib/catalogProductImage';
import { lumberImageProfile } from '@/lib/lumberProductImage';
import type { CatalogProduct } from '@/types/poWizardV2';

export interface CatalogPicture {
  /** A site-relative address. */
  url: string;
  /** The warning shown with an illustration that isn't the exact model; null for a real picture. */
  label: string | null;
  alt: string;
}

type PictureProduct = Pick<CatalogProduct, 'supplier_sku' | 'category' | 'dimension'> & { name?: string | null | undefined; description?: string | null | undefined };

/**
 * The picture the purchase order picker shows for a product, with the warning that must travel with an illustration:
 * the catalog's own picture first, then the studio picture of 2×4, 2×6 and 2×8 framing lumber. Null when the picker
 * shows only its generic placeholder.
 */
export function catalogProductPicture(product: PictureProduct): CatalogPicture | null {
  const uploaded = uploadedCatalogImage(product);
  if (uploaded) {
    const label = uploadedCatalogImageLabel(product);
    return { url: uploaded, label, alt: `${label ? 'Category illustration' : 'Representative picture'} — ${product.name || product.dimension || product.description || product.supplier_sku}` };
  }
  const profile = lumberImageProfile(product);
  const studio = profile === '2x4' ? twoByFourImage : profile === '2x6' ? twoBySixImage : profile === '2x8' ? twoByEightImage : null;
  if (!profile || !studio) return null;
  return { url: studio.url, label: null, alt: `Representative ${profile.replace('x', '×')} lumber with rectangular end-grain profile` };
}
