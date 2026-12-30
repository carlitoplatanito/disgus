import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAndRepairDefaults } from '../scripts/relay-health.mjs';

test(
  'default relays are reachable and can be repaired from NIP-66 directory',
  {
    skip: !process.env.NOSTR_LIVE && 'set NOSTR_LIVE=1',
    timeout: 120000,
  },
  async () => {
    const update = process.env.UPDATE_RELAYS === '1';
    const result = await checkAndRepairDefaults({ update });

    assert.ok(
      result.final.length >= 2,
      `Expected at least 2 healthy relays, got ${result.final.length}`
    );

    if (!update && result.dead.length > 0) {
      const deadList = result.dead.map((r) => `${r.url} (${r.error})`).join(', ');
      const replacementList = result.replacements.join(', ') || 'none found';
      assert.fail(
        `Dead default relays detected: ${deadList}. Suggested replacements: ${replacementList}`
      );
    }
  }
);
