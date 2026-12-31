import { useState, useCallback, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { saveProjectSetupWith } from '@/lib/projectSetupSave';
import { generateSOVLines, getVisibleQuestions, type Answers, type BuildingType } from '@/lib/setupWizardRules';

export * from '@/lib/setupWizardRules';

/* ══════════════════════════════════════════════════════════════════════
   MAIN HOOK
   ══════════════════════════════════════════════════════════════════════ */

export function useSetupWizardV2(
  projectId?: string,
  initialAnswers?: Answers,
  initialBuildingType?: BuildingType | null,
) {
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<Answers>(initialAnswers ?? {});
  const [buildingType, setBuildingType] = useState<BuildingType | null>(initialBuildingType ?? null);

  const visibleQuestions = useMemo(
    () => buildingType ? getVisibleQuestions(buildingType, answers) : [],
    [buildingType, answers],
  );

  const sovLines = useMemo(
    () => buildingType ? generateSOVLines(buildingType, answers) : [],
    [buildingType, answers],
  );

  const setAnswer = useCallback((fieldKey: string, value: any) => {
    setAnswers(prev => ({ ...prev, [fieldKey]: value }));
  }, []);

  const selectBuildingType = useCallback((bt: BuildingType) => {
    setBuildingType(bt);
    // Preserve contract values when resetting scope answers
    setAnswers(prev => ({
      contract_value: prev["contract_value"],
      fc_contract_value: prev["fc_contract_value"],
      gc_tc_contract_value: prev["gc_tc_contract_value"],
      material_responsibility: prev["material_responsibility"],
      equipment_responsibility: prev["equipment_responsibility"],
      equipment_budget: prev["equipment_budget"],
    }));
  }, []);

  // Internal save logic — can be called with an explicit project ID
  const _saveToDb = useCallback(async (pid: string, creatorOrgId?: string, creatorOrgType?: string, userId?: string) => {
    if (!buildingType) throw new Error('No building type selected');
    return saveProjectSetupWith(supabase, { projectId: pid, buildingType, answers, creatorOrgId, creatorOrgType, userId });
  }, [buildingType, answers]);

  // Legacy save: uses the projectId passed to the hook
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!projectId) throw new Error('No projectId provided');
      await _saveToDb(projectId);
    },
    onError: (error) => {
      console.error('[SetupWizardV2] Save error:', error);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['setup_answers', projectId] });
      qc.invalidateQueries({ queryKey: ['setup_answers_count', projectId] });
      qc.invalidateQueries({ queryKey: ['project', projectId] });
      qc.invalidateQueries({ queryKey: ['project_basic', projectId] });
      qc.invalidateQueries({ queryKey: ['project_contracts', projectId] });
      qc.invalidateQueries({ queryKey: ['project_sov', projectId] });
      qc.invalidateQueries({ queryKey: ['contract_sov', projectId] });
      qc.invalidateQueries({ queryKey: ['project_sovs_lock_check', projectId] });
    },
  });

  const refreshAfterSave = useCallback((pid: string) => {
    qc.invalidateQueries({ queryKey: ['setup_answers', pid] });
    qc.invalidateQueries({ queryKey: ['setup_answers_count', pid] });
    qc.invalidateQueries({ queryKey: ['project', pid] });
    qc.invalidateQueries({ queryKey: ['project_basic', pid] });
    qc.invalidateQueries({ queryKey: ['project_contracts', pid] });
    qc.invalidateQueries({ queryKey: ['project_sov', pid] });
    qc.invalidateQueries({ queryKey: ['contract_sov', pid] });
    qc.invalidateQueries({ queryKey: ['project_sovs_lock_check', pid] });
  }, [qc]);

  // Standalone save: accepts an explicit projectId (for use in unified create flow)
  const saveAll = useCallback(async (pid: string, creatorOrgId?: string, creatorOrgType?: string, userId?: string) => {
    const result = await _saveToDb(pid, creatorOrgId, creatorOrgType, userId);
    refreshAfterSave(pid);
    return result;
  }, [_saveToDb, refreshAfterSave]);

  return {
    buildingType,
    selectBuildingType,
    answers,
    setAnswer,
    visibleQuestions,
    sovLines,
    save: saveMutation.mutateAsync,
    saveAll,
    refreshAfterSave,
    isSaving: saveMutation.isPending,
  };
}
