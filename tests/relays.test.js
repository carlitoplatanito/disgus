import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizeRelays, resolveRelaysFrom } from '../src/helpers/relay-utils.js';
import { hasNip07 } from '../src/helpers/nip07.js';
import { selectRelaysFromNip66 } from '../scripts/relay-health.mjs';

const defaultRelays = JSON.parse(
  fs.readFileSync(new URL('../src/helpers/default-relays.json', import.meta.url), 'utf8')
);

test('normalizeRelays trims, dedupes, strips trailing slashes, and filters invalid URLs', () => {
  const input = [
    ' wss://relay.damus.io/ ',
    'wss://relay.damus.io',
    'https://not-a-relay.com',
    'invalid-url',
    '',
    'ws://localhost:7777/',
  ];
  assert.deepEqual(normalizeRelays(input), [
    'wss://relay.damus.io',
    'ws://localhost:7777',
  ]);
});

test('normalizeRelays accepts comma- or newline-separated strings', () => {
  assert.deepEqual(
    normalizeRelays('wss://nos.lol/, wss://relay.primal.net\nwss://nostr.mom'),
    ['wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom']
  );
  assert.deepEqual(normalizeRelays(''), []);
  assert.deepEqual(normalizeRelays(null), []);
});

test('resolveRelaysFrom falls back to defaults when candidates are empty', () => {
  assert.deepEqual(resolveRelaysFrom(defaultRelays, []), defaultRelays);
  assert.deepEqual(resolveRelaysFrom(defaultRelays, undefined, [], ''), defaultRelays);
  assert.deepEqual(
    resolveRelaysFrom(defaultRelays, [], 'wss://nos.lol/', 'wss://relay.damus.io'),
    ['wss://nos.lol']
  );
});

test('default-relays.json contains unique wss:// URLs and no known-dead relays', () => {
  assert.ok(Array.isArray(defaultRelays));
  assert.ok(defaultRelays.length >= 2);
  const normalized = normalizeRelays(defaultRelays);
  assert.deepEqual(normalized, defaultRelays);
  for (const url of defaultRelays) {
    assert.ok(url.startsWith('wss://'), `Expected wss:// URL, got ${url}`);
  }
  const dead = ['wss://brb.io', 'wss://relay.nosphr.com', 'wss://relay.nostr.bg'];
  for (const bad of dead) {
    assert.ok(!defaultRelays.includes(bad), `Default relays should not include ${bad}`);
  }
});

test('selectRelaysFromNip66 ranks by monitor count and excludes restricted/invalid relays', () => {
  const openTags = [['n', 'clearnet'], ['R', '!auth'], ['R', '!payment'], ['R', '!writes']];
  const events = [
    {
      pubkey: 'm1',
      tags: [['d', 'wss://fast-two-monitors.example/'], ['rtt-open', '120'], ...openTags],
    },
    {
      pubkey: 'm2',
      tags: [['d', 'wss://fast-two-monitors.example'], ['rtt-open', '180'], ...openTags],
    },
    {
      pubkey: 'm1',
      tags: [['d', 'wss://one-monitor.example'], ['rtt-open', '50'], ...openTags],
    },
    {
      pubkey: 'm1',
      tags: [['d', 'wss://paid.example'], ['rtt-open', '40'], ['n', 'clearnet'], ['R', '!auth'], ['R', 'payment'], ['R', '!writes']],
    },
    {
      pubkey: 'm1',
      tags: [['d', 'wss://auth.example'], ['rtt-open', '40'], ['n', 'clearnet'], ['R', 'auth'], ['R', '!payment'], ['R', '!writes']],
    },
    {
      pubkey: 'm1',
      tags: [['d', 'wss://restricted.example'], ['rtt-open', '40'], ['n', 'clearnet'], ['R', '!auth'], ['R', '!payment'], ['R', 'writes']],
    },
    {
      pubkey: 'm1',
      tags: [['d', 'ws://abc123.onion'], ['rtt-open', '40'], ['n', 'tor'], ['R', '!auth'], ['R', '!payment'], ['R', '!writes']],
    },
    {
      pubkey: 'm1',
      tags: [['d', 'wss://relay.example/outbox'], ['rtt-open', '40'], ...openTags],
    },
    {
      pubkey: 'm1',
      tags: [['d', 'wss://excluded.example'], ['rtt-open', '10'], ...openTags],
    },
  ];

  const selected = selectRelaysFromNip66(events, { exclude: ['wss://excluded.example'] });
  assert.deepEqual(selected, [
    'wss://fast-two-monitors.example',
    'wss://one-monitor.example',
  ]);
});

test('hasNip07 detects valid NIP-07 window.nostr objects', () => {
  assert.equal(hasNip07({}), false);
  assert.equal(hasNip07({ nostr: {} }), false);
  assert.equal(hasNip07({ nostr: { getPublicKey: () => {} } }), false);
  assert.equal(
    hasNip07({ nostr: { getPublicKey: () => {}, signEvent: () => {} } }),
    true
  );
});
