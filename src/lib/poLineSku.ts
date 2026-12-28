import { supabase } from '@/integrations/supabase/client';
import { fillMissingSkusWith } from '@/lib/poWizardSave';

/** Fills a missing product code from the line's catalog product so a saved line never loses its catalog match. */
export async function fillMissingSkus<T extends { supplier_sku?: string | null | undefined; catalog_item_id?: string | null | undefined }>(items: T[]): Promise<T[]> {
  return fillMissingSkusWith(supabase, items);
}
