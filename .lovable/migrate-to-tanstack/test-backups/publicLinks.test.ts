import { describe, it, expect } from 'vitest';
import { isPrivatePreviewHost } from '@/lib/publicLinks';
describe('outside approval links', () => {
  it('never use private preview hosts', () => {
    expect(isPrivatePreviewHost('id-preview--0472b31b.lovable.app')).toBe(true);
    expect(isPrivatePreviewHost('abc.lovableproject.com')).toBe(true);
  });
  it('keep public domains', () => {
    expect(isPrivatePreviewHost('ontime.build')).toBe(false);
    expect(isPrivatePreviewHost('omni-work.lovable.app')).toBe(false);
  });
});
