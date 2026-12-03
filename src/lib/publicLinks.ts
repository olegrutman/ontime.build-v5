/**
 * Origin for links sent to people outside the app (owners, architects, clients).
 * Preview/editor hosts sit behind Lovable workspace access, so outside recipients
 * would see "Request access". Those hosts always map to the public app domain.
 */
export const PUBLIC_APP_ORIGIN = 'https://ontime.build';

export function isPrivatePreviewHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h.startsWith('id-preview--') ||
    h.startsWith('preview--') ||
    h.endsWith('.lovableproject.com') ||
    h === 'localhost' ||
    h === '127.0.0.1'
  );
}

export function publicAppOrigin(): string {
  if (typeof window === 'undefined') return PUBLIC_APP_ORIGIN;
  return isPrivatePreviewHost(window.location.hostname) ? PUBLIC_APP_ORIGIN : window.location.origin;
}

export function externalLink(path: string): string {
  return `${publicAppOrigin()}${path.startsWith('/') ? path : `/${path}`}`;
}
