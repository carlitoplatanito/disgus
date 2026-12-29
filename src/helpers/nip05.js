import { isNip05, isValid } from 'nostr-tools/nip05';

const checks = new Map();

/**
 * Check that the domain in a NIP-05 name confirms the pubkey, once per page load.
 */
export function verifyNip05(pubkey, nip05) {
  // shortcut: blocks literal IP addresses only, a hostname can still resolve to the reader's
  // own network; upgrade if checks ever go through a server
  if (typeof nip05 !== 'string' || !isNip05(nip05) || /\.(\d+|0x[\da-f]*)$/i.test(nip05)) {
    return Promise.resolve(false);
  }
  const key = `${pubkey}:${nip05}`;
  if (!checks.has(key)) checks.set(key, isValid(pubkey, nip05));
  return checks.get(key);
}
