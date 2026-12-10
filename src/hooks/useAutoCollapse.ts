import { useCallback, useEffect, useState } from 'react';

/**
 * Collapse state that always follows the data: the card opens or closes with
 * `defaultCollapsed`, and a hand-made toggle lasts only until that default or
 * `resetKey` changes or the screen is left. Nothing is stored, so an old choice
 * can never keep a card open after the reason to open it has gone.
 */
export function useAutoCollapse(defaultCollapsed: boolean, resetKey = '') {
  const [override, setOverride] = useState<boolean | null>(null);
  useEffect(() => { setOverride(null); }, [defaultCollapsed, resetKey]);
  const collapsed = override ?? defaultCollapsed;
  const toggle = useCallback(() => setOverride((value) => !(value ?? defaultCollapsed)), [defaultCollapsed]);
  return { collapsed, toggle };
}
