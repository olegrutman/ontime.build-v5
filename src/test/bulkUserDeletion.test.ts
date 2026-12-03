import { describe, it, expect, vi } from 'vitest';
import { validateBulkDeletion, deleteUsersSequentially } from '../../supabase/functions/_shared/bulkUserDeletion';

const actor = '11111111-1111-4111-8111-111111111111';
const first = '22222222-2222-4222-8222-222222222222';
const second = '33333333-3333-4333-8333-333333333333';
describe('owner bulk user deletion', () => {
  it('allows the platform owner to delete multiple users', () => {
    expect(validateBulkDeletion('PLATFORM_OWNER', actor, [first, second], ' Test cleanup ').ids).toEqual([first, second]);
  });
  it.each(['PLATFORM_ADMIN', 'SUPPORT_AGENT', 'NONE', null])('rejects non-owner role %s', role => {
    expect(() => validateBulkDeletion(role, actor, [first], 'Cleanup')).toThrow('Only the platform owner');
  });
  it('rejects self-deletion before any deletions', () => {
    expect(() => validateBulkDeletion('PLATFORM_OWNER', actor, [first, actor], 'Cleanup')).toThrow('own account');
  });
  it('requires a reason', () => {
    expect(() => validateBulkDeletion('PLATFORM_OWNER', actor, [first], ' ')).toThrow('reason');
  });
  it('deletes duplicate selections only once', () => {
    expect(validateBulkDeletion('PLATFORM_OWNER', actor, [first, first], 'Cleanup').ids).toEqual([first]);
  });
  it('returns individual failures and continues with other users', async () => {
    const remove = vi.fn(async (id: string) => { if (id === first) throw new Error('Protected account'); });
    expect(await deleteUsersSequentially([first, second], remove)).toEqual([
      { user_id: first, deleted: false, error: 'Protected account' }, { user_id: second, deleted: true },
    ]);
    expect(remove.mock.calls).toEqual([[first], [second]]);
  });
});