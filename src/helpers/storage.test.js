import test from 'node:test';
import assert from 'node:assert/strict';
import { safeStorageGet, safeStorageSet, safeStorageRemove } from './storage.js';

test('safeStorageGet, safeStorageSet, and safeStorageRemove work with in-memory storage', () => {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  assert.equal(safeStorageGet('missing', mockStorage), null);
  assert.equal(safeStorageSet('user', '{"pubkey":"abc"}', mockStorage), true);
  assert.equal(safeStorageGet('user', mockStorage), '{"pubkey":"abc"}');
  assert.equal(safeStorageRemove('user', mockStorage), true);
  assert.equal(safeStorageGet('user', mockStorage), null);
});

test('safeStorage helpers catch SecurityError and QuotaExceededError without throwing', () => {
  const throwingStorage = {
    getItem: () => {
      const err = new Error('The operation is insecure.');
      err.name = 'SecurityError';
      throw err;
    },
    setItem: () => {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      throw err;
    },
    removeItem: () => {
      throw new Error('Storage disabled');
    },
  };

  assert.equal(safeStorageGet('key', throwingStorage), null);
  assert.equal(safeStorageSet('key', 'value', throwingStorage), false);
  assert.equal(safeStorageRemove('key', throwingStorage), false);
});

test('safeStorage helpers handle null and undefined storage gracefully', () => {
  assert.equal(safeStorageGet('key', null), null);
  assert.equal(safeStorageSet('key', 'value', null), false);
  assert.equal(safeStorageRemove('key', null), false);

  assert.equal(safeStorageGet('key', undefined), null);
  assert.equal(safeStorageSet('key', 'value', undefined), false);
  assert.equal(safeStorageRemove('key', undefined), false);
});
