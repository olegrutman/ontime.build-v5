import { supabase } from '@/integrations/supabase/client';
import { createMaterialOrderFromItemWith, createWorkOrderFromItemWith } from '@/lib/fieldItemConversionData';

export {
  conversionFor,
  FIELD_NO_SUPPLIER_NOTE,
  STAND_IN_SUPPLIER_ID,
  needsSupplierChoice,
} from '@/lib/fieldItemConversionData';

/** Creates an unpriced draft change/work order from a crew's extra-work item, then marks the item converted. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createWorkOrderFromItem(item: any, userId: string): Promise<string> {
  return createWorkOrderFromItemWith(supabase, item, userId);
}

/** Creates one unpriced draft order and preserves the crew's exact catalog selection. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createMaterialOrderFromItem(item: any): Promise<string> {
  return createMaterialOrderFromItemWith(supabase, item);
}
