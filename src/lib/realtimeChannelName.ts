/**
 * Gives each subscription its own channel name. The realtime client hands back the
 * existing channel when a name is reused, and adding listeners to an already-subscribed
 * channel throws, so two components (or a quick re-mount) must never share a name.
 */
export function uniqueChannelName(base: string): string {
  return `${base}-${Math.random().toString(36).slice(2)}`;
}
