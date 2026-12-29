const MARKER = ' — Work done: ';

/** An invoice line's own text and the "what was done" note the sender added to it. */
export function splitWorkDone(text: string | null | undefined): { main: string; note: string | null } {
  const value = text ?? '';
  const i = value.lastIndexOf(MARKER);
  if (i < 0) return { main: value, note: null };
  return { main: value.slice(0, i), note: value.slice(i + MARKER.length) };
}
