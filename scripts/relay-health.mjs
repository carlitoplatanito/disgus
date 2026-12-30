import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const DEFAULT_RELAYS_PATH = new URL('../src/helpers/default-relays.json', import.meta.url);
const DEFAULT_DIRECTORY_RELAYS = ['wss://relay.nostr.watch', 'wss://relaypag.es'];

function normalizeRelayUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:') return null;
    return trimmed.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function probeRelay(url, { timeoutMs = 8000 } = {}) {
  return new Promise((resolve) => {
    const start = Date.now();
    let settled = false;
    let ws;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        // Ignore close errors
      }
      resolve({ url, ms: Date.now() - start, ...result });
    };

    try {
      ws = new WebSocket(url);
    } catch (err) {
      finish({ ok: false, error: err?.message || String(err) });
      return;
    }

    const timer = setTimeout(() => {
      finish({ ok: false, error: 'timeout' });
    }, timeoutMs);

    ws.onopen = () => {
      try {
        ws.send(JSON.stringify(['REQ', 'health', { kinds: [1], limit: 1 }]));
      } catch (err) {
        finish({ ok: false, error: err?.message || String(err) });
      }
    };

    ws.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data);
        if (data[0] === 'EOSE' || data[0] === 'EVENT') {
          finish({ ok: true });
        } else if (data[0] === 'CLOSED') {
          finish({ ok: false, error: data[2] || 'CLOSED' });
        }
      } catch {
        // Ignore non-JSON frames
      }
    };

    ws.onerror = () => {
      finish({ ok: false, error: 'websocket error' });
    };
  });
}

function queryDirectoryRelay(url, filter, timeoutMs) {
  return new Promise((resolve) => {
    const events = [];
    let settled = false;
    let ws;

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        // Ignore close errors
      }
      resolve(events);
    };

    try {
      ws = new WebSocket(url);
    } catch {
      finish();
      return;
    }

    const timer = setTimeout(finish, timeoutMs);

    ws.onopen = () => {
      try {
        ws.send(JSON.stringify(['REQ', 'nip66', filter]));
      } catch {
        finish();
      }
    };

    ws.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data);
        if (data[0] === 'EVENT' && data[2]) {
          events.push(data[2]);
        } else if (data[0] === 'EOSE' || data[0] === 'CLOSED') {
          finish();
        }
      } catch {
        // Ignore non-JSON frames
      }
    };

    ws.onerror = finish;
  });
}

export async function fetchNip66Events({
  directoryRelays = DEFAULT_DIRECTORY_RELAYS,
  sinceSeconds = 86400,
  limit = 2000,
  timeoutMs = 15000,
} = {}) {
  const since = Math.floor(Date.now() / 1000) - sinceSeconds;
  const filter = { kinds: [30166], since, limit };
  const batches = await Promise.all(
    directoryRelays.map((relayUrl) => queryDirectoryRelay(relayUrl, filter, timeoutMs))
  );

  const seenIds = new Set();
  const merged = [];
  for (const batch of batches) {
    for (const event of batch) {
      if (event?.id) {
        if (seenIds.has(event.id)) continue;
        seenIds.add(event.id);
      }
      merged.push(event);
    }
  }
  return merged;
}

function median(numbers) {
  if (!numbers || numbers.length === 0) return Infinity;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function isEligibleRelayUrl(rawUrl) {
  const normalized = normalizeRelayUrl(rawUrl);
  if (!normalized || !normalized.startsWith('wss://')) return null;
  try {
    const parsed = new URL(normalized);
    if (parsed.hostname.endsWith('.onion')) return null;
    if (parsed.pathname !== '/' && parsed.pathname !== '') return null;
    return normalized;
  } catch {
    return null;
  }
}

export function selectRelaysFromNip66(events, { exclude = [], max = 10 } = {}) {
  const excludeSet = new Set(
    exclude.map((u) => normalizeRelayUrl(u)).filter(Boolean)
  );
  const disqualified = new Set();
  const byRelay = new Map();

  for (const event of events || []) {
    const tags = Array.isArray(event?.tags) ? event.tags : [];
    const dTag = tags.find((t) => t[0] === 'd')?.[1];
    const url = isEligibleRelayUrl(dTag);
    if (!url || excludeSet.has(url)) continue;

    const rTags = tags.filter((t) => t[0] === 'R').map((t) => t[1]);
    if (rTags.includes('auth') || rTags.includes('payment') || rTags.includes('writes')) {
      disqualified.add(url);
      continue;
    }

    const nTags = tags.filter((t) => t[0] === 'n').map((t) => t[1]);
    if (nTags.length > 0 && !nTags.includes('clearnet')) continue;

    if (!rTags.includes('!auth') || !rTags.includes('!payment')) {
      continue;
    }

    if (!byRelay.has(url)) {
      byRelay.set(url, { monitors: new Set(), rtts: [] });
    }
    const entry = byRelay.get(url);
    if (event.pubkey) {
      entry.monitors.add(event.pubkey);
    }
    const rttRaw = tags.find((t) => t[0] === 'rtt-open')?.[1];
    const rtt = Number(rttRaw);
    if (Number.isFinite(rtt) && rtt >= 0) {
      entry.rtts.push(rtt);
    }
  }

  const ranked = [];
  for (const [url, entry] of byRelay.entries()) {
    if (disqualified.has(url)) continue;
    ranked.push({
      url,
      monitorCount: entry.monitors.size,
      medianRtt: median(entry.rtts),
    });
  }

  ranked.sort((a, b) => {
    if (b.monitorCount !== a.monitorCount) {
      return b.monitorCount - a.monitorCount;
    }
    return a.medianRtt - b.medianRtt;
  });

  return ranked.slice(0, max).map((r) => r.url);
}

export function readDefaultRelays() {
  const raw = fs.readFileSync(DEFAULT_RELAYS_PATH, 'utf8');
  return JSON.parse(raw);
}

export function writeDefaultRelays(list) {
  fs.writeFileSync(DEFAULT_RELAYS_PATH, JSON.stringify(list, null, 2) + '\n', 'utf8');
}

export async function checkAndRepairDefaults({
  update = false,
  target = 4,
  defaults,
} = {}) {
  const current = defaults ? [...defaults] : readDefaultRelays();
  const probeResults = await Promise.all(current.map((url) => probeRelay(url)));
  const healthy = probeResults.filter((r) => r.ok);
  const dead = probeResults.filter((r) => !r.ok);

  const replacements = [];
  if (dead.length > 0 || healthy.length < target) {
    const events = await fetchNip66Events();
    const candidates = selectRelaysFromNip66(events, {
      exclude: current,
      max: 25,
    });

    for (const candidate of candidates) {
      if (healthy.length + replacements.length >= target) break;
      const res = await probeRelay(candidate);
      if (res.ok) {
        replacements.push(candidate);
      }
    }
  }

  const final = [...healthy.map((r) => r.url), ...replacements];

  if (update && (dead.length > 0 || replacements.length > 0) && final.length > 0) {
    writeDefaultRelays(final);
  }

  return { healthy, dead, replacements, final };
}

async function main() {
  const update = process.argv.includes('--update');
  const result = await checkAndRepairDefaults({ update });

  console.log('Healthy relays:', result.healthy.map((r) => `${r.url} (${r.ms}ms)`).join(', ') || 'none');
  if (result.dead.length > 0) {
    console.log('Dead relays:', result.dead.map((r) => `${r.url} (${r.error})`).join(', '));
  }
  if (result.replacements.length > 0) {
    console.log('Replacements:', result.replacements.join(', '));
  }
  console.log('Final relays:', result.final.join(', '));

  if ((result.dead.length > 0 && !update) || result.final.length === 0) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
