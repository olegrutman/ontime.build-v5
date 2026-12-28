type Simplify<T> = { [K in keyof T]: T[K] };

/** T with every possibly-undefined property made optional and no longer undefined. */
export type Defined<T> = Simplify<
  { [K in keyof T as undefined extends T[K] ? never : K]: T[K] } & {
    [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>;
  }
>;

function strip<T extends object>(value: T): Defined<T> {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) out[key] = entry;
  }
  return out as Defined<T>;
}

/**
 * Drops undefined-valued keys from a row (or each row of a list) before it is saved.
 * JSON already omits undefined values on the wire, so the saved data is unchanged;
 * this makes that explicit for the type checker.
 */
export function omitUndefined<T extends object>(value: T[]): Defined<T>[];
export function omitUndefined<T extends object>(value: T): Defined<T>;
export function omitUndefined<T extends object>(value: T | T[]): Defined<T> | Defined<T>[] {
  return Array.isArray(value) ? value.map((row) => strip(row)) : strip(value);
}
