import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

import { type PartnerOrg, type PartnerPerson, ORG_TYPE_ORDER, byRecentWork, loadPartnerDirectory } from '@/lib/partnerDirectoryData';

export { ORG_TYPE_ORDER };
export type { PartnerOrg, PartnerPerson };

export function usePartnerDirectory() {
  const { user, userOrgRoles } = useAuth();
  const [partners, setPartners] = useState<PartnerOrg[]>([]);
  const [people, setPeople] = useState<PartnerPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'organizations' | 'people'>('organizations');

  const currentOrg = userOrgRoles[0]?.organization;

  useEffect(() => {
    if (currentOrg?.id) {
      fetchPartners();
    }
  }, [currentOrg?.id]);

  const fetchPartners = async () => {
    if (!currentOrg?.id) return;

    setLoading(true);
    try {
      const directory = await loadPartnerDirectory(supabase, currentOrg.id);
      setPartners(directory.partners);
      setPeople(directory.people);
    } catch (error) {
      console.error('Error fetching team members:', error);
      setPartners([]);
      setPeople([]);
    }
    setLoading(false);
  };

  // Filter partners by search query
  const filteredPartners = useMemo(() => {
    if (!searchQuery.trim()) return partners;
    const query = searchQuery.toLowerCase();
    return partners.filter(
      (p) =>
        p.name.toLowerCase().includes(query) ||
        p.org_code.toLowerCase().includes(query) ||
        (p.most_recent_project && p.most_recent_project.toLowerCase().includes(query))
    );
  }, [partners, searchQuery]);

  // Filter people by search query
  const filteredPeople = useMemo(() => {
    if (!searchQuery.trim()) return people;
    const query = searchQuery.toLowerCase();
    return people.filter(
      (p) =>
        p.name.toLowerCase().includes(query) ||
        p.email.toLowerCase().includes(query) ||
        p.org_name.toLowerCase().includes(query) ||
        (p.most_recent_project && p.most_recent_project.toLowerCase().includes(query))
    );
  }, [people, searchQuery]);

  // Group partners by type
  const groupedPartners = useMemo(() => {
    const groups: Record<string, PartnerOrg[]> = {};
    ORG_TYPE_ORDER.forEach((type) => {
      groups[type] = filteredPartners
        .filter((p) => p.type === type)
        .sort(byRecentWork);
    });
    return groups;
  }, [filteredPartners]);

  // Group people by org type
  const groupedPeople = useMemo(() => {
    const groups: Record<string, PartnerPerson[]> = {};
    ORG_TYPE_ORDER.forEach((type) => {
      groups[type] = filteredPeople
        .filter((p) => p.org_type === type)
        .sort(byRecentWork);
    });
    return groups;
  }, [filteredPeople]);

  return {
    user,
    loading,
    searchQuery,
    setSearchQuery,
    activeTab,
    setActiveTab,
    partners,
    people,
    filteredPartners,
    filteredPeople,
    groupedPartners,
    groupedPeople,
  };
}
