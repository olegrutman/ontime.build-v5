/** Funnel choice for products that have no value in the current field. */
export const NOT_LISTED = '__not_listed__';
export const NOT_LISTED_LABEL = 'Other / not listed';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyCatalogFilters<Q extends { match: any; or: any }>(query: Q, filters: Record<string, string | undefined | null>): Q {
  const exact: Record<string, string> = {};
  const blank: string[] = [];
  for (const [field, value] of Object.entries(filters)) {
    if (!value) continue;
    if (value === NOT_LISTED) blank.push(field); else exact[field] = value;
  }
  let q = Object.keys(exact).length ? query.match(exact) : query;
  for (const field of blank) q = q.or(`${field}.is.null,${field}.eq.`);
  return q;
}

/** Adds the "not listed" choice when several values exist and some products are blank. */
export function withNotListedOption<T extends { value: string; count: number }>(values: T[], totalProducts: number): T[] {
  const valued = values.reduce((s, v) => s + v.count, 0);
  if (values.length < 2 || valued >= totalProducts) return values;
  return [...values, { value: NOT_LISTED, count: totalProducts - valued } as T];
}
