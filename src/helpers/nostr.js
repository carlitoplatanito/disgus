import { SimplePool, finalizeEvent, getEventHash, generateSecretKey, getPublicKey } from 'nostr-tools';
import { hexToBytes, bytesToHex } from 'nostr-passkey';
import { safeStorageGet, safeStorageSet, safeStorageRemove } from './storage.js';

export const getComments = (config, rootEvent, force) => new Promise((resolve) => {
  const { relays } = config;
  const pool = new SimplePool();
  let comments = [];
  let since = 0;
  let cached = {};
  let returned = false;
  const commentsCacheKey = `c:${rootEvent.id}`;
  const cachedCommentsJson = safeStorageGet(commentsCacheKey);

  if (cachedCommentsJson) {
    try {
      cached = JSON.parse(cachedCommentsJson);
      if (cached?.comments) {
        comments = cached.comments;
        if (comments && !force) {
          resolve(comments);
          return;
        }
        since = force ? 0 : (cached.updated_at || 0);
      }
    } catch (e) {
      /* ignore invalid JSON */
    }
  }

  const queriedIds = new Set([rootEvent.id]);
  const seenIds = new Set();
  if (comments && comments.length > 0) {
    comments.forEach((c) => {
      if (c && c.id) {
        queriedIds.add(c.id);
        seenIds.add(c.id);
      }
    });
  }

  const fetchPass = (idsToQuery) => {
    let newEventsFound = 0;
    const sub = pool.subscribe(relays, {
      limit: 500,
      kinds: [1],
      since,
      '#e': Array.from(idsToQuery)
    }, {
      onevent(event) {
        // O(1) set lookup instead of O(N) Array.prototype.some scan
        if (event && event.id && !seenIds.has(event.id)) {
          seenIds.add(event.id);
          comments.push(event);
          newEventsFound++;
        }
        if (!safeStorageGet(`e:${event.id}`)) {
          safeStorageSet(`e:${event.id}`, JSON.stringify(event));
        }
      },
      oneose() {
        try { sub.close(); } catch (e) { /* ignore */ }

        // Check if any newly discovered comments have IDs that haven't been queried yet
        const unqueriedIds = new Set();
        comments.forEach((c) => {
          if (c && c.id && !queriedIds.has(c.id)) {
            unqueriedIds.add(c.id);
            queriedIds.add(c.id);
          }
        });

        if (unqueriedIds.size > 0 && newEventsFound > 0) {
          fetchPass(unqueriedIds);
        } else {
          if (returned) return;

          // Deduplicate in O(N) using Set-tracking instead of O(N²) filter + findIndex
          const dedupSeen = new Set();
          const _comments = [];
          for (let i = 0; i < comments.length; i++) {
            const item = comments[i];
            if (item && item.id && !dedupSeen.has(item.id)) {
              dedupSeen.add(item.id);
              _comments.push(item);
            }
          }
          const now = Math.floor(Date.now() / 1000);

          safeStorageSet(commentsCacheKey, JSON.stringify({
            ...cached,
            updated_at: now,
            comments: _comments
          }));
          cached.updated_at = now;
          resolve(_comments);
          returned = true;

          try { pool.close(relays); } catch (e) { /* ignore */ }
        }
      }
    });
  };

  fetchPass(queriedIds);
});

export const getPubkey = (pubkey, relays) => new Promise((resolve) => {
  let user = { pubkey, created_at: 0 };
  let returned = false;
  const cachedProfile = safeStorageGet(`p:${pubkey}`);

  if (cachedProfile) {
    try {
      const parsed = JSON.parse(cachedProfile);
      if (parsed && typeof parsed === 'object') {
        user = { ...parsed, pubkey };
        if (user.created_at > 0) {
          resolve(user);
          return;
        }
      }
    } catch (e) {
      safeStorageRemove(`p:${pubkey}`);
    }
  }

  const pool = new SimplePool();
  const sub = pool.subscribe(relays, {
    kinds: [0],
    authors: [pubkey]
  }, {
    onevent(_event) {
      if (returned) return;
      if (!user.created_at || _event.created_at > user.created_at) {
        try {
          user = {
            ...user,
            ...JSON.parse(_event.content),
            pubkey,
            created_at: _event.created_at
          };
          safeStorageSet(`p:${pubkey}`, JSON.stringify(user));
          resolve(user);
          returned = true;
        } catch (e) {
          // invalid JSON content
        }
      }
    },
    oneose() {
      try { sub.close(); } catch (e) { /* ignore */ }
      try { pool.close(relays); } catch (e) { /* ignore */ }
    }
  });
});

export const createRootEvent = (config) => new Promise((resolve) => {
  const { pubkey, title, description, canonical, relays } = config;
  const tags = [];
  let content = title || '';

  if (pubkey) {
    tags.push(['p', pubkey]);
    content += ` by #[${tags.length - 1}]`;
  }

  if (description) {
    content += `\n${description}`;
  }

  content += `\nMore: ${canonical}\n\nComments powered by Disgus`;

  tags.push(['r', canonical]);
  tags.push(['client', 'Disgus']);

  const secretKey = generateSecretKey();
  const signedEvent = finalizeEvent({
    kind: 1,
    content,
    tags,
    created_at: Math.floor(Date.now() / 1000),
  }, secretKey);

  const user = { pubkey: getPublicKey(secretKey), privateKey: bytesToHex(secretKey) };

  postComment(signedEvent, user, relays).then((_event) => {
    safeStorageSet(`r:${canonical}`, JSON.stringify(_event));
    resolve(_event);
  });
});

export const getRootEvent = (config) => new Promise((resolve) => {
  const { pubkey, canonical, relays, event_id } = config;
  let returned = false;
  const cachedEventJson = event_id ? safeStorageGet(`e:${event_id}`) : null;

  if (event_id && cachedEventJson) {
    try {
      const cached = JSON.parse(cachedEventJson);
      if (cached && cached.id && Array.isArray(cached.tags)) {
        safeStorageSet(`r:${canonical}`, JSON.stringify(cached));
        resolve(cached);
        return;
      } else {
        safeStorageRemove(`e:${event_id}`);
      }
    } catch (e) {
      safeStorageRemove(`e:${event_id}`);
    }
  }

  const cachedRootJson = safeStorageGet(`r:${canonical}`);
  if (cachedRootJson) {
    try {
      const cached = JSON.parse(cachedRootJson);
      if (cached && cached.id && Array.isArray(cached.tags)) {
        resolve(cached);
        return;
      } else {
        safeStorageRemove(`r:${canonical}`);
      }
    } catch (e) {
      safeStorageRemove(`r:${canonical}`);
    }
  }

  const pool = new SimplePool();
  let sub;

  if (event_id) {
    sub = pool.subscribe(relays, { ids: [event_id], kinds: [1], limit: 1 }, {
      onevent(event) {
        if (returned) return;
        safeStorageSet(`e:${event_id}`, JSON.stringify(event));
        safeStorageSet(`r:${canonical}`, JSON.stringify(event));
        resolve(event);
        returned = true;
      },
      oneose() {
        if (!returned) {
          returned = true;
          resolve(null);
        }
        try { sub.close(); } catch (e) { /* ignore */ }
        try { pool.close(relays); } catch (e) { /* ignore */ }
      }
    });
    return;
  }

  const filter = { '#r': [canonical] };
  if (pubkey) {
    filter['#p'] = [pubkey];
  }

  sub = pool.subscribe(relays, { limit: 1, kinds: [1], ...filter }, {
    onevent(event) {
      if (returned) return;
      safeStorageSet(`r:${canonical}`, JSON.stringify(event));
      resolve(event);
      returned = true;
    },
    oneose() {
      if (!returned) {
        returned = true;
        resolve(null);
      }
      try { sub.close(); } catch (e) { /* ignore */ }
      try { pool.close(relays); } catch (e) { /* ignore */ }
    }
  });
});

export const postComment = (event, user, relays) => new Promise((resolve) => {
  const pool = new SimplePool();
  const now = Math.floor(Date.now() / 1000);
  let returned = false;
  let signedEvent;

  (async () => {
    if (user?.signer) {
      signedEvent = await user.signer.signEvent({
        kind: 1,
        content: event.content,
        tags: event.tags,
        created_at: now,
      });
    } else if (user?.privateKey) {
      signedEvent = finalizeEvent({
        kind: 1,
        content: event.content,
        tags: event.tags,
        created_at: now,
      }, hexToBytes(user.privateKey));
    } else if (window.nostr) {
      event.kind = 1;
      event.created_at = now;
      event.id = getEventHash(event);
      const { sig } = await window.nostr.signEvent(event);
      event.sig = sig;
      signedEvent = event;
    } else {
      alert('No signing method available. Install a NIP-07 extension or use a passkey.');
      return;
    }

    const pubs = pool.publish(relays, signedEvent);
    pubs.forEach((p) => {
      p.then(() => {
        if (!returned) {
          resolve(signedEvent);
          returned = true;
        }
      }).catch((err) => {
        console.log(err);
      });
    });
  })();
});
