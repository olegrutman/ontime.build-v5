import { useMutation, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export { linesFromIntake, type AiIntakeLine } from '@/lib/coIntake';

export interface AiIntakeStartResult {
  intake_id: string;
  status: 'pending';
}

/** Start an async intake job. Returns immediately with the intake_id. */
export function useStartAiIntake() {
  return useMutation({
    mutationFn: async (input: {
      project_id: string;
      source_kind: 'paste' | 'voice';
      raw_text?: string | undefined;
      voice_url?: string | undefined;
    }): Promise<AiIntakeStartResult> => {
      const { data, error } = await supabase.functions.invoke('co-ai-intake', {
        body: input,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as AiIntakeStartResult;
    },
  });
}

/** Back-compat alias for older call sites. */
export const useRunAiIntake = useStartAiIntake;

/** Poll an intake row until status leaves 'pending'. */
export function useAiIntake(intakeId: string | null | undefined) {
  return useQuery({
    queryKey: ['co-ai-intake', intakeId],
    enabled: !!intakeId,
    refetchInterval: (query) => {
      const row = query.state.data as { status?: string | undefined } | undefined;
      if (!row?.status || row.status === 'pending') return 1500;
      return false;
    },
    queryFn: async () => {
      const { data, error } = await supabase
        .from('co_ai_intakes')
        .select('id, status, output_json, error_message, model, raw_text')
        .eq('id', intakeId!)
        .single();
      if (error) throw error;
      return data;
    },
  });
}
