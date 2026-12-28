import { supabase } from '@/integrations/supabase/client';
import { savePickerOrderWith, type SavePickerOrderArgs } from '@/lib/coPickerSave';

/** Saves the order, every scope line, Crew invitation and add-item activity in one database transaction. */
export function savePickerOrder(args: SavePickerOrderArgs): Promise<string[]> {
  return savePickerOrderWith(supabase, args);
}
