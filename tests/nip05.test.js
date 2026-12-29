import test from 'node:test';
import assert from 'node:assert/strict';
import { useFetchImplementation } from 'nostr-tools/nip05';
import { verifyNip05 } from '../src/helpers/nip05.js';

const pubkey = 'a'.repeat(64);
let requests = [];

function stubFetch(respond) {
  requests = [];
  useFetchImplementation(async (url) => {
    requests.push(url);
    return respond();
  });
}
const names = (value) => () => ({ status: 200, json: async () => ({ names: value }) });

test('verifyNip05 confirms a match with one request for repeated checks', async () => {
  stubFetch(names({ bob: pubkey }));
  const results = await Promise.all([verifyNip05(pubkey, 'bob@match.example'), verifyNip05(pubkey, 'bob@match.example')]);
  assert.deepEqual(results, [true, true]);
  assert.deepEqual(requests, ['https://match.example/.well-known/nostr.json?name=bob']);
});

test('verifyNip05 rejects a name that belongs to another pubkey or nobody', async () => {
  stubFetch(names({ bob: 'c'.repeat(64) }));
  assert.equal(await verifyNip05(pubkey, 'bob@other.example'), false);
  assert.equal(await verifyNip05(pubkey, 'eve@other.example'), false);
});

test('verifyNip05 rejects when the domain cannot be read', async () => {
  stubFetch(() => { throw new TypeError('Failed to fetch'); });
  assert.equal(await verifyNip05(pubkey, 'bob@down.example'), false);
});

test('verifyNip05 ignores case and surrounding spaces', async () => {
  stubFetch(names({ alice: pubkey }));
  assert.equal(await verifyNip05(pubkey, ' Alice@Case.Example '), true);
  assert.equal(await verifyNip05(pubkey, 'alice@case.example'), true);
  assert.deepEqual(requests, ['https://case.example/.well-known/nostr.json?name=alice']);
});

test('verifyNip05 blocks only whole local-only domain suffixes', async () => {
  stubFetch(names({ bob: pubkey }));
  assert.equal(await verifyNip05(pubkey, 'bob@notlocal.example'), true);
  assert.equal(await verifyNip05(pubkey, 'bob@my.thelocal'), true);
});

test('verifyNip05 never requests invalid names, IP addresses or local-only domains', async () => {
  stubFetch(names({ _: pubkey, bob: pubkey }));
  for (const value of [undefined, null, 1, {}, ['bob@match.example'], '', 'bob', 'bob@localhost', '192.168.1.1', 'bob@10.0.0.1', 'bob@0x7f.0.0.0x1', 'bob@127.0.0.0X1',
    'bob@app.localhost', 'app.localhost', 'bob@App.LOCALHOST', 'bob@printer.local', 'bob@api.internal', 'bob@nas.home.arpa', 'bob@home.arpa', 'home.arpa']) {
    assert.equal(await verifyNip05(pubkey, value), false);
  }
  assert.deepEqual(requests, []);
});
