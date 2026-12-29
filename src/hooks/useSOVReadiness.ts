import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { sovReadiness } from '@/lib/sovView';

interface SOVReadiness {
  isReady: boolean;
  pendingContracts: number;
  loading: boolean;
  message: string;
}

interface Contract {
  id: string;
  contract_sum: number | null;
  trade: string | null;
  to_org_id: string | null;
  from_org_id: string | null;
}

interface SOV {
  id: string;
  contract_id: string | null;
}

export function useSOVReadiness(
  projectId: string | undefined,
  userOrgId: string | undefined,
  isProjectCreator: boolean = false
): SOVReadiness & { refetch: () => void } {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [sovs, setSovs] = useState<SOV[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  const fetchData = useCallback(async () => {
    if (!projectId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [contractsResult, sovsResult] = await Promise.all([
        supabase
          .from('project_contracts')
          .select('id, contract_sum, trade, to_org_id, from_org_id')
          .eq('project_id', projectId),
        supabase
          .from('project_sov')
          .select('id, contract_id, is_locked')
          .eq('project_id', projectId)
          .eq('sov_kind', 'base'),
      ]);

      setContracts((contractsResult.data || []) as Contract[]);
      setSovs((sovsResult.data || []) as SOV[]);
    } catch (error) {
      console.error('Error fetching SOV readiness data:', error);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Compute readiness status - only check if SOVs EXIST for primary contracts
  const readiness = useMemo((): SOVReadiness => {
    if (loading) {
      return {
        isReady: false,
        pendingContracts: 0,
        loading: true,
        message: 'Checking SOV status...'
      };
    }

    return { ...sovReadiness(contracts, sovs as { contract_id: string | null; is_locked?: boolean | null }[], userOrgId, isProjectCreator), loading: false };
  }, [contracts, sovs, loading, userOrgId, isProjectCreator]);

  return {
    ...readiness,
    refetch: fetchData
  };
}
