/**
 * Parses an incoming universal link or custom scheme URL (e.g., https://app/r/slug or studyroomos://r/slug)
 * into a safe internal route path.
 */
export function parseDeepLinkPath(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const match = parsed.pathname.match(/^\/(r\/[a-z0-9_-]+|f\/[a-z0-9_-]+|study|dashboard)/i);
    if (match) return match[0];
    if (parsed.protocol === 'studyroomos:' && parsed.host === 'r') {
      const slug = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (slug) return `/r/${slug}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function registerCapacitorDeepLinks(onNavigate: (path: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const cap = (
    window as unknown as {
      Capacitor?: {
        Plugins?: {
          App?: {
            addListener?: (
              event: string,
              cb: (data: { url: string }) => void,
            ) => { remove?: () => void };
          };
        };
      };
    }
  ).Capacitor;

  const appPlugin = cap?.Plugins?.App;
  if (!appPlugin?.addListener) return () => {};

  const handle = appPlugin.addListener('appUrlOpen', ({ url }) => {
    const path = parseDeepLinkPath(url);
    if (path) onNavigate(path);
  });

  return () => handle?.remove?.();
}
