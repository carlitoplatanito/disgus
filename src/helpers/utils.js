let browserLocales = typeof navigator !== 'undefined'
    ? (navigator.languages === undefined ? [navigator.language] : navigator.languages)
    : ['en-US'];

if (typeof browserLocales === 'undefined') {
    browserLocales = ['en-US'];
}

browserLocales = browserLocales.filter((l) => l.length > 2).map(l => l.replace('_', '-'));

export { browserLocales };

const formatterCache = new Map();

/**
 * Cache and reuse Intl.DateTimeFormat instances.
 * Instantiating Intl.DateTimeFormat on every formatDate call creates
 * substantial CPU overhead and garbage collection pressure during list rendering.
 */
function getDateTimeFormatter(locales, options) {
    const localeKey = Array.isArray(locales) ? locales.join(',') : String(locales);
    const cacheKey = `${localeKey}_${options.dateStyle}_${options.timeStyle}`;
    let formatter = formatterCache.get(cacheKey);
    if (!formatter) {
        formatter = new Intl.DateTimeFormat(locales, options);
        formatterCache.set(cacheKey, formatter);
    }
    return formatter;
}

export function formatDate(date, locales = browserLocales) {
    // Anyone can publish an event with a created_at beyond the range Date supports.
    if (isNaN(date)) return 'Unknown date';

    // Compare numeric local date components to avoid expensive toLocaleDateString() allocations
    const now = new Date();
    const today = now.getFullYear() === date.getFullYear() &&
                  now.getMonth() === date.getMonth() &&
                  now.getDate() === date.getDate();
    const options = { dateStyle: today ? undefined : 'short', timeStyle: today ? 'medium' : 'short' };

    return getDateTimeFormatter(locales, options).format(date);
}

export function classNames(...classes) {
    return classes.filter(Boolean).join(' ')
}

export function sanitizeUrl(url) {
    if (typeof url !== 'string') return null;
    const trimmed = url.trim();
    if (!trimmed) return null;

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return trimmed;
        }
        // Disallow data:image/svg+xml and restrict data URIs to safe raster image MIME types
        // to prevent script execution/XSS via embedded SVG scripts or non-image content.
        if (parsed.protocol === 'data:' && /^data:image\/(?:png|jpe?g|gif|webp)(?:;[a-z0-9-]+=[a-z0-9-]+)*;base64,/i.test(trimmed)) {
            return trimmed;
        }
    } catch (e) {
        // Relative or invalid URL format
        return null;
    }
    return null;
}

// Profiles are arbitrary JSON from relays; React crashes when asked to render an object as a name.
export function getDisplayName(profile, pubkey) {
    return [profile?.display_name, profile?.name].find((name) => name && typeof name === 'string') || pubkey;
}

// Cached ids can be malformed: encoders throw on non-hex and accept wrong lengths, so drop the link instead.
export function nostrUri(encode, value) {
    if (!/^[0-9a-f]{64}$/.test(value?.id ?? value)) return undefined;
    return `nostr:${encode(value)}`;
}

export function getParentEventId(tags) {
    if (!Array.isArray(tags)) return null;

    const eTags = tags.filter((t) => Array.isArray(t) && t[0] === 'e' && t[1]);
    if (eTags.length === 0) return null;

    // 1. NIP-10 marked 'reply' tag
    const replyTag = eTags.find((t) => t[3] === 'reply');
    if (replyTag) return replyTag[1];

    // 2. NIP-10 marked 'root' tag
    const rootTag = eTags.find((t) => t[3] === 'root');
    if (rootTag) return rootTag[1];

    // 3. Positional / unmarked tags (filter out 'mention' tags)
    const nonMentionTags = eTags.filter((t) => t[3] !== 'mention');
    if (nonMentionTags.length === 1) {
        return nonMentionTags[0][1];
    } else if (nonMentionTags.length >= 2) {
        return nonMentionTags[nonMentionTags.length - 1][1];
    }

    return eTags[eTags.length - 1][1];
}
