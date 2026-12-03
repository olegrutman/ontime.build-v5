export interface BulkDeleteResult { user_id: string; deleted: boolean; error?: string }

export function validateBulkDeletion(role: string | null, actorId: string, ids: unknown, reason: unknown): { ids: string[]; reason: string } {
  if (role !== 'PLATFORM_OWNER') throw new Error('Only the platform owner can delete users in bulk.');
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 25 || ids.some(id => typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) {
    throw new Error('Select between 1 and 25 users.');
  }
  if (ids.includes(actorId)) throw new Error('You cannot delete your own account.');
  if (typeof reason !== 'string' || reason.trim().length < 3) throw new Error('A reason is required.');
  return { ids: [...new Set(ids)] as string[], reason: reason.trim() };
}

export async function deleteUsersSequentially(ids: string[], remove: (id: string) => Promise<void>): Promise<BulkDeleteResult[]> {
  const results: BulkDeleteResult[] = [];
  for (const user_id of ids) {
    try {
      await remove(user_id);
      results.push({ user_id, deleted: true });
    } catch (error) {
      results.push({ user_id, deleted: false, error: error instanceof Error ? error.message : 'Deletion failed.' });
    }
  }
  return results;
}