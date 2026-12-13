import DEFAULT_RELAYS from './default-relays.json';
import { normalizeRelays, resolveRelaysFrom } from './relay-utils';

export { DEFAULT_RELAYS, normalizeRelays };

export function resolveRelays(...candidates) {
  return resolveRelaysFrom(DEFAULT_RELAYS, ...candidates);
}
