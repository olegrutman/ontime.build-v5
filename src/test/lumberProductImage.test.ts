import { describe, expect, it } from 'vitest';
import { isTwoByFourLumber } from '@/lib/lumberProductImage';

describe('2×4 representative product image assignment', () => {
  it.each(['2x4', '2 x 4', '2×4', '2" X 4"', '2x4x8'])('matches explicit 2×4 lumber: %s', dimension => {
    expect(isTwoByFourLumber({ category: 'FramingLumber', dimension })).toBe(true);
  });
  it.each(['2x6', '4x4', '2x40', '12x4', null])('does not assign the 2×4 image to other dimensions: %s', dimension => {
    expect(isTwoByFourLumber({ category: 'FramingLumber', dimension })).toBe(false);
  });
  it('does not assign lumber imagery to a hardware member-size specification', () => {
    expect(isTwoByFourLumber({ category: 'Hardware', dimension: '2x4' })).toBe(false);
  });
});