import { isNip05, isValid } from 'nostr-tools/nip05';

const checks = new Map();

/**
 * Check that the domain in a NIP-05 name confirms the pubkey, once per page load.
 */
export function verifyNip05(pubkey, nip05) {
  if (typeof nip05 !== 'string') return Promise.resolve(false);
  // Domains list names in lowercase and the lookup is case-sensitive
  const name = nip05.trim().toLowerCase();
  // shortcut: blocks literal IP addresses and local-only domains, any other hostname can still
  // resolve to the reader's own network; upgrade if checks ever go through a server
  if (!isNip05(name) || /(^|[@.])(\d+|0x[\da-f]*|localhost|local|internal|home\.arpa)$/.test(name)) {
    return Promise.resolve(false);
  }
  const key = `${pubkey}:${name}`;
  if (!checks.has(key)) checks.set(key, isValid(pubkey, name));
  return checks.get(key);
}
