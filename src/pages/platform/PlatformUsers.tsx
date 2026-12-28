import { useState, useEffect } from 'react';
import { useNavigate } from '@/lib/router-compat';
import { PlatformLayout } from '@/components/platform/PlatformLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Search, ChevronLeft, ChevronRight, UserPlus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { CreateUserDialog } from '@/components/platform/CreateUserDialog';
import { BulkDeleteUsersDialog } from '@/components/platform/BulkDeleteUsersDialog';
import { Checkbox } from '@/components/ui/checkbox';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';
import type { BulkDeleteResult } from '../../../supabase/functions/_shared/bulkUserDeletion';
import { platformBulkDeleteUsers } from "@/lib/platformBulkDeleteUsers.functions";

interface UserRow {
  user_id: string;
  email: string;
  full_name: string | null;
  created_at: string;
}

export default function PlatformUsers() {
  const navigate = useNavigate();
  const { user: currentUser, platformRole } = useAuth();
  const isOwner = platformRole === 'PLATFORM_OWNER';
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTargets, setDeleteTargets] = useState<UserRow[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [failures, setFailures] = useState<BulkDeleteResult[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const PAGE_SIZE = 25;

  useEffect(() => { setPage(0); }, [query]);
  useEffect(() => { setSelectedIds([]); setFailures([]); }, [query, page]);

  const selectableUsers = users.filter(u => u.user_id !== currentUser?.id);
  const selectedUsers = users.filter(u => selectedIds.includes(u.user_id));
  const toggleUser = (id: string, checked: boolean) => setSelectedIds(ids => checked ? [...new Set([...ids, id])] : ids.filter(value => value !== id));
  const deleteSelected = async (reason: string) => {
    if (!isOwner || deleting || deleteTargets.length === 0) return;
    setDeleting(true);
    setFailures([]);
    try {
      const data = await platformBulkDeleteUsers({
        data: { user_ids: deleteTargets.map(u => u.user_id), reason },
      });
      if ('error' in data || !Array.isArray(data.results)) throw new Error(('error' in data && data.error) || 'Unable to confirm deletion results.');
      const results = data.results as BulkDeleteResult[];
      const deleted = results.filter(result => result.deleted).map(result => result.user_id);
      const failed = results.filter(result => !result.deleted);
      setUsers(previous => previous.filter(u => !deleted.includes(u.user_id)));
      setTotalCount(count => Math.max(0, count - deleted.length));
      setSelectedIds(failed.map(result => result.user_id));
      setFailures(failed);
      setDeleteOpen(false);
      setRefreshKey(k => k + 1);
      toast({ title: `${deleted.length} user${deleted.length === 1 ? '' : 's'} deleted`, description: failed.length ? `${failed.length} could not be deleted. See the reasons below.` : 'The selected accounts were removed.', variant: failed.length ? 'destructive' : 'default' });
      if (deleted.length === users.length && page > 0) setPage(p => p - 1);
    } catch (error) {
      toast({ title: 'Deletion not confirmed', description: error instanceof Error ? error.message : 'Please refresh before trying again.', variant: 'destructive' });
      setRefreshKey(k => k + 1);
    } finally { setDeleting(false); }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      let request = supabase
        .from('profiles')
        .select('user_id, email, full_name, created_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

      if (query.trim().length > 0) {
        const q = `%${query.trim()}%`;
        request = request.or(`email.ilike.${q},full_name.ilike.${q}`);
      }

      const { data, count } = await request;
      if (cancelled) return;
      const nextUsers = (data || []) as UserRow[];
      const visibleIds = new Set(nextUsers.map(u => u.user_id));
      setUsers(nextUsers);
      setSelectedIds(ids => ids.filter(id => visibleIds.has(id)));
      setTotalCount(count || 0);
      setLoading(false);
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, page, refreshKey]);

  return (
    <PlatformLayout
      title="Users"
      breadcrumbs={[{ label: 'Platform', href: '/platform' }, { label: 'Users' }]}
    >
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="relative flex-1 min-w-0 basis-full sm:basis-auto max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search by email or name..." className="pl-10" value={query} disabled={deleting} onChange={(e) => { setLoading(true); setSelectedIds([]); setQuery(e.target.value); }} />
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <UserPlus className="h-4 w-4 mr-2" /> Add User
        </Button>
      </div>

      <CreateUserDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={() => setRefreshKey((k) => k + 1)} />
      {isOwner && <div className="flex flex-wrap items-center gap-3 mb-4">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Checkbox aria-label="Select all users on this page" disabled={loading || deleting || selectableUsers.length === 0}
            checked={selectedIds.length > 0 && selectableUsers.every(u => selectedIds.includes(u.user_id)) ? true : selectedIds.length > 0 ? 'indeterminate' : false}
            onCheckedChange={checked => setSelectedIds(checked === true ? selectableUsers.map(u => u.user_id) : [])} />
          Select this page
        </label>
        <span className="text-sm text-muted-foreground">{selectedUsers.length} selected</span>
        <Button variant="destructive" disabled={selectedUsers.length === 0 || loading || deleting} onClick={() => { setDeleteTargets(selectedUsers); setDeleteOpen(true); }}>
          <Trash2 className="h-4 w-4 mr-2 shrink-0" />Delete selected
        </Button>
      </div>}
      {isOwner && deleteOpen && <BulkDeleteUsersDialog open={deleteOpen} onOpenChange={setDeleteOpen} users={deleteTargets} busy={deleting} onConfirm={deleteSelected} />}
      {failures.length > 0 && <div role="alert" className="mb-4 border border-destructive rounded-md p-3 text-sm space-y-2">
        {failures.map(result => <p key={result.user_id} className="break-words"><span className="font-medium">{users.find(u => u.user_id === result.user_id)?.email || 'User'}</span>: {result.error}</p>)}
      </div>}

      {!loading && totalCount > 0 && (
        <p className="text-sm text-muted-foreground mb-3">
          Showing {page * PAGE_SIZE + 1}&ndash;{Math.min((page + 1) * PAGE_SIZE, totalCount)} of {totalCount} user{totalCount !== 1 ? 's' : ''}
        </p>
      )}

      {/* Desktop table */}
      <Card className="hidden md:block">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                {isOwner && <TableHead className="w-14"><span className="sr-only">Select user</span></TableHead>}
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={isOwner ? 4 : 3} className="text-center py-8 text-muted-foreground">Loading...</TableCell></TableRow>
              ) : users.length === 0 ? (
                <TableRow><TableCell colSpan={isOwner ? 4 : 3} className="text-center py-8 text-muted-foreground">No users found</TableCell></TableRow>
              ) : (
                users.map((u) => (
                  <TableRow key={u.user_id} className="cursor-pointer hover:bg-accent/50" onClick={() => navigate(`/platform/users/${u.user_id}`)}>
                    {isOwner && <TableCell onClick={e => e.stopPropagation()}><label className="flex min-h-11 items-center justify-center">
                      <Checkbox aria-label={`Select ${u.email}`} disabled={deleting || u.user_id === currentUser?.id} checked={selectedIds.includes(u.user_id)} onCheckedChange={checked => toggleUser(u.user_id, checked === true)} />
                    </label></TableCell>}
                    <TableCell className="font-medium">{u.full_name || '—'}</TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">{format(new Date(u.created_at), 'MMM d, yyyy')}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Mobile cards */}
      <div className="md:hidden space-y-2">
        {loading ? (
          <p className="text-center py-8 text-muted-foreground">Loading...</p>
        ) : users.length === 0 ? (
          <p className="text-center py-8 text-muted-foreground">No users found</p>
        ) : (
          users.map((u) => (
            <Card key={u.user_id} className="cursor-pointer active:bg-accent/50" onClick={() => navigate(`/platform/users/${u.user_id}`)}>
              <CardContent className="p-4 flex items-start gap-3">
                {isOwner && <label className="flex min-h-11 w-11 shrink-0 items-center justify-center" onClick={e => e.stopPropagation()}>
                  <Checkbox aria-label={`Select ${u.email}`} disabled={deleting || u.user_id === currentUser?.id} checked={selectedIds.includes(u.user_id)} onCheckedChange={checked => toggleUser(u.user_id, checked === true)} />
                </label>}
                <div className="min-w-0 flex-1">
                <p className="font-medium text-sm truncate">{u.full_name || '—'}</p>
                <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                <p className="text-xs text-muted-foreground mt-1">{format(new Date(u.created_at), 'MMM d, yyyy')}</p>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {totalCount > PAGE_SIZE && (
        <div className="flex items-center justify-between mt-4">
          <Button variant="outline" size="sm" disabled={deleting || page === 0} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft className="h-4 w-4 mr-1" /> Previous
          </Button>
          <span className="text-sm text-muted-foreground">Page {page + 1} of {Math.ceil(totalCount / PAGE_SIZE)}</span>
          <Button variant="outline" size="sm" disabled={deleting || (page + 1) * PAGE_SIZE >= totalCount} onClick={() => setPage((p) => p + 1)}>
            Next <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        </div>
      )}
    </PlatformLayout>
  );
}
