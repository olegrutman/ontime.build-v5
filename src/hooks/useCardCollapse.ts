import { useCallback, useEffect, useState } from 'react';

const PREFIX = 'ontime_card_';

function read(key: string, defaultCollapsed: boolean): boolean {
  try {
    const stored = localStorage.getItem(PREFIX + key);
    if (stored === 'collapsed') return true;
    if (stored === 'open') return false;
    return defaultCollapsed;
  } catch { return defaultCollapsed; }
}

/**
 * Remember whether a card is collapsed, per card key, so a screen stays the
 * size the user chose next time they open it.
 *
 * With no choice stored yet the card follows `defaultCollapsed`, which a caller
 * can derive from the data (e.g. "open only when something needs review"). A
 * choice the user made by hand always wins over that default.
 */
export function useCardCollapse(key: string, defaultCollapsed = false) {
  const [collapsed, setCollapsed] = useState(() => read(key, defaultCollapsed));
  // Follow a later key change (e.g. switching projects on the same screen) or a
  // default that changes once data arrives.
  useEffect(() => { setCollapsed(read(key, defaultCollapsed)); }, [key, defaultCollapsed]);
  const toggle = useCallback(() => {
    setCollapsed(value => {
      const next = !value;
      try { localStorage.setItem(PREFIX + key, next ? 'collapsed' : 'open'); } catch { /* storage unavailable */ }
      return next;
    });
  }, [key]);
  return { collapsed, toggle };
}
