/**
 * Check whether a NIP-07 browser extension (window.nostr) is available
 * with the required getPublicKey and signEvent methods.
 */
export function hasNip07(win = typeof window !== 'undefined' ? window : undefined) {
  return Boolean(
    win?.nostr &&
    typeof win.nostr.getPublicKey === 'function' &&
    typeof win.nostr.signEvent === 'function'
  );
}
