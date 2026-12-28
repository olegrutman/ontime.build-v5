import { supabase } from '@/integrations/supabase/client';
import { generateCONumberWith } from '@/lib/coNumber';

export function generateCONumber(args: {
  projectId: string;
  creatorOrgId: string;
  assignedToOrgId: string | null;
  isTM: boolean;
}): Promise<string> {
  return generateCONumberWith(supabase, args);
}
