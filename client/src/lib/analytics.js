/**
 * Vercel Web Analytics, called before every event is sent. Game codes and personal rejoin tokens (?t=…)
 * open real games, so they must never leave the app: keep only the kind of page, drop query and hash.
 */
export function redactEvent(event) {
  try {
    const { origin, pathname } = new URL(event.url, window.location.origin);
    const path = pathname.replace(/^\/(join|play|admin\/game)\/.+$/, '/$1/[kod]');
    return { ...event, url: origin + path };
  } catch {
    return null; // can't be cleaned → don't send
  }
}
