import { decode } from 'nostr-tools/nip19';
import { hexToBytes } from 'nostr-tools/utils';

export function parsePrivateKey(input) {
  const key = input.trim();
  if (/^[0-9a-f]{64}$/i.test(key)) return hexToBytes(key);

  const decoded = decode(key);
  if (decoded.type !== 'nsec') throw new Error('Not a private key');
  return decoded.data;
}

/**
 * Add profile details to a session. Session fields win, and a profile can never
 * supply a way to sign, because anyone can publish any field in a profile.
 */
export function addProfileToSession(session, { signer, privateKey, passkey, ...profile }) {
  return { ...profile, ...session };
}

/**
 * Return the user a saved session may restore, or null if it must be deleted.
 * Guests are the only users whose private key may be kept in storage.
 */
export function restoreSession(json, passkeyPubkey) {
  let saved;
  try {
    saved = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof saved?.pubkey !== 'string') return null;

  if (saved.privateKey) {
    return /^Random (Guest|User|User from Disgus)$/.test(saved.about) ? saved : null;
  }
  // A passkey session has no signer until it is unlocked again
  return saved.pubkey === passkeyPubkey && !saved.extension ? null : { pubkey: saved.pubkey };
}
