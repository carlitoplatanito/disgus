import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSecretKey } from 'nostr-tools/pure';
import { npubEncode, nsecEncode } from 'nostr-tools/nip19';
import { bytesToHex } from 'nostr-tools/utils';
import { addProfileToSession, parsePrivateKey, restoreSession } from '../src/helpers/session.js';

const pubkey = 'a'.repeat(64);
const privateKey = 'b'.repeat(64);
const restore = (saved, passkeyPubkey = null) => restoreSession(JSON.stringify(saved), passkeyPubkey);

test('parsePrivateKey accepts hex and nsec', () => {
  const secretKey = generateSecretKey();
  assert.deepEqual(parsePrivateKey(` ${bytesToHex(secretKey)}\n`), secretKey);
  assert.deepEqual(parsePrivateKey(nsecEncode(secretKey)), secretKey);
});

test('parsePrivateKey rejects anything else', () => {
  for (const input of ['', 'nope', 'ab', npubEncode(pubkey), 'z'.repeat(64)]) {
    assert.throws(() => parsePrivateKey(input), undefined, input);
  }
});

test('addProfileToSession never takes signing fields from a profile', () => {
  const profile = { pubkey: 'c'.repeat(64), name: 'Alice', privateKey, signer: {}, passkey: true };
  assert.deepEqual(addProfileToSession({ pubkey }, profile), { pubkey, name: 'Alice' });
});

test('addProfileToSession keeps signing fields already in the session', () => {
  const session = { pubkey, privateKey, signer: {}, passkey: true };
  assert.deepEqual(addProfileToSession(session, { name: 'Alice', privateKey: 'd'.repeat(64) }), { ...session, name: 'Alice' });
});

test('restoreSession rejects a pasted key saved by an older version', () => {
  assert.equal(restore({ pubkey, privateKey }), null);
  assert.equal(restore({ pubkey, privateKey, name: 'Alice', about: 'Hello' }), null);
  assert.equal(restore({ pubkey, privateKey, about: 'Random Username, bitcoiner' }), null);
});

test('restoreSession keeps guests from every version', () => {
  for (const about of ['Random Guest', 'Random User', 'Random User from Disgus']) {
    const guest = { pubkey, privateKey, name: 'Randy', about };
    assert.deepEqual(restore(guest), guest);
  }
});

test('restoreSession keeps extension users but not locked passkeys', () => {
  assert.deepEqual(restore({ pubkey }), { pubkey });
  assert.deepEqual(restore({ pubkey, name: 'Stale name' }), { pubkey });
  assert.deepEqual(restore({ pubkey }, 'c'.repeat(64)), { pubkey });
  assert.equal(restore({ pubkey }, pubkey), null);
  assert.deepEqual(restore({ pubkey, extension: true }, pubkey), { pubkey });
});

test('restoreSession rejects invalid entries', () => {
  for (const json of ['{', 'null', '{}', '"text"', '{"pubkey":1}']) {
    assert.equal(restoreSession(json, null), null, json);
  }
});
