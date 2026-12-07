import { describe, expect, it } from 'vitest';
import { isTwoByFourLumber, lumberImageProfile } from '@/lib/lumberProductImage';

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

describe('2×6 representative product image assignment', () => {
  it.each(['2x6', '2 x 6', '2×6', '2" X 6"', '2x6x12'])('matches explicit 2×6 lumber: %s', dimension => {
    expect(lumberImageProfile({ category: 'FramingLumber', dimension })).toBe('2x6');
  });
  it('preserves the separate 2×4 image', () => {
    expect(lumberImageProfile({ category: 'FramingLumber', dimension: '2x4' })).toBe('2x4');
  });
  it.each(['4x4', '6x6', '2x60', '12x6', null])('does not match other sizes: %s', dimension => {
    expect(lumberImageProfile({ category: 'FramingLumber', dimension })).toBeNull();
  });
  it.each(['Hardware', 'FinishLumber', 'EngineeredWood'])('does not match other categories: %s', category => {
    expect(lumberImageProfile({ category, dimension: '2x6' })).toBeNull();
  });
});

describe('2×8 representative product image assignment', () => {
  it.each(['2x8', '2 x 8', '2×8', '2" X 8"', '2x8x10'])('matches explicit 2×8 lumber: %s', dimension => {
    expect(lumberImageProfile({ category: 'FramingLumber', dimension })).toBe('2x8');
  });
  it('preserves the separate 2×4 and 2×6 images', () => {
    expect(lumberImageProfile({ category: 'FramingLumber', dimension: '2x4' })).toBe('2x4');
    expect(lumberImageProfile({ category: 'FramingLumber', dimension: '2x6' })).toBe('2x6');
  });
  it.each(['2x10', '8x8', '2x80', '12x8', null])('does not match other sizes: %s', dimension => {
    expect(lumberImageProfile({ category: 'FramingLumber', dimension })).toBeNull();
  });
  it.each(['Hardware', 'FinishLumber', 'EngineeredWood'])('does not match other categories: %s', category => {
    expect(lumberImageProfile({ category, dimension: '2x8' })).toBeNull();
  });
});