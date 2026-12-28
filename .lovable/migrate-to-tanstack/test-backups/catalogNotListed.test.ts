import { describe, it, expect } from 'vitest';
import { NOT_LISTED, withNotListedOption } from '@/lib/catalogNotListed';

describe('Other / not listed funnel choice', () => {
  it('adds it when several values exist and some products are blank', () => {
    const out = withNotListedOption([{ value: '10 ft', count: 5 }, { value: '12 ft', count: 3 }], 16);
    expect(out.at(-1)).toEqual({ value: NOT_LISTED, count: 8 });
  });
  it('is not added when every product has a value', () => {
    expect(withNotListedOption([{ value: 'a', count: 2 }, { value: 'b', count: 2 }], 4)).toHaveLength(2);
  });
});
