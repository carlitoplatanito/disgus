/**
 * Helpers for parsing host page CSS colors, resolving effective background/foreground
 * colors across DOM/Shadow boundaries, and observing runtime theme changes.
 */

function clampByte(v) {
  return Math.max(0, Math.min(255, v));
}

function clampUnit(v) {
  return Math.max(0, Math.min(1, v));
}

function parseAlpha(alphaStr) {
  if (alphaStr === undefined || alphaStr === null || alphaStr === '') {
    return 1;
  }
  const trimmed = alphaStr.trim();
  if (trimmed.endsWith('%')) {
    const val = parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(val) ? clampUnit(val / 100) : null;
  }
  const val = parseFloat(trimmed);
  return Number.isFinite(val) ? clampUnit(val) : null;
}

function parseRgbChannel(token) {
  const trimmed = token.trim();
  if (trimmed.endsWith('%')) {
    const val = parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(val) ? clampByte((val / 100) * 255) : null;
  }
  const val = parseFloat(trimmed);
  return Number.isFinite(val) ? clampByte(val) : null;
}

function parseUnitOrPercent(token, percentScale = 1) {
  const trimmed = token.trim();
  if (trimmed.endsWith('%')) {
    const val = parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(val) ? (val / 100) * percentScale : null;
  }
  const val = parseFloat(trimmed);
  return Number.isFinite(val) ? val : null;
}

function parseHueDegrees(token) {
  const trimmed = token.trim().toLowerCase();
  if (trimmed === 'none') return 0;
  if (trimmed.endsWith('deg')) {
    const v = parseFloat(trimmed.slice(0, -3));
    return Number.isFinite(v) ? v : null;
  }
  if (trimmed.endsWith('rad')) {
    const v = parseFloat(trimmed.slice(0, -3));
    return Number.isFinite(v) ? (v * 180) / Math.PI : null;
  }
  if (trimmed.endsWith('grad')) {
    const v = parseFloat(trimmed.slice(0, -4));
    return Number.isFinite(v) ? v * 0.9 : null;
  }
  if (trimmed.endsWith('turn')) {
    const v = parseFloat(trimmed.slice(0, -4));
    return Number.isFinite(v) ? v * 360 : null;
  }
  const v = parseFloat(trimmed);
  return Number.isFinite(v) ? v : null;
}

function linearToSrgb(c) {
  const clamped = clampUnit(c);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function oklabToSrgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const rLin = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return {
    r: clampByte(linearToSrgb(rLin) * 255),
    g: clampByte(linearToSrgb(gLin) * 255),
    b: clampByte(linearToSrgb(bLin) * 255),
  };
}

function splitSlashAlpha(body) {
  const slashIdx = body.indexOf('/');
  if (slashIdx === -1) {
    return { coordsPart: body.trim(), alpha: 1 };
  }
  const coordsPart = body.slice(0, slashIdx).trim();
  const alphaPart = body.slice(slashIdx + 1).trim();
  const alpha = parseAlpha(alphaPart);
  if (alpha === null) return null;
  return { coordsPart, alpha };
}

/**
 * Parses a CSS color string into `{ r, g, b, a }` (`r,g,b` in 0..255, `a` in 0..1).
 * Returns `null` if unparseable.
 */
export function parseCssColor(colorStr) {
  if (typeof colorStr !== 'string') return null;
  const str = colorStr.trim().toLowerCase();
  if (!str) return null;

  if (str === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  // Hex formats: #rgb, #rgba, #rrggbb, #rrggbbaa
  if (str.startsWith('#')) {
    const hex = str.slice(1);
    if (!/^[0-9a-f]+$/.test(hex)) return null;
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
    return null;
  }

  // rgb(...) / rgba(...)
  const rgbMatch = /^rgba?\(([^)]+)\)$/.exec(str);
  if (rgbMatch) {
    const inner = rgbMatch[1].trim();
    if (inner.includes(',')) {
      const parts = inner.split(',');
      if (parts.length !== 3 && parts.length !== 4) return null;
      const r = parseRgbChannel(parts[0]);
      const g = parseRgbChannel(parts[1]);
      const b = parseRgbChannel(parts[2]);
      const a = parts.length === 4 ? parseAlpha(parts[3]) : 1;
      if (r === null || g === null || b === null || a === null) return null;
      return { r, g, b, a };
    }

    const split = splitSlashAlpha(inner);
    if (!split) return null;
    const tokens = split.coordsPart.split(/\s+/);
    if (tokens.length !== 3) return null;
    const r = parseRgbChannel(tokens[0]);
    const g = parseRgbChannel(tokens[1]);
    const b = parseRgbChannel(tokens[2]);
    if (r === null || g === null || b === null) return null;
    return { r, g, b, a: split.alpha };
  }

  // color(srgb r g b [/ a])
  const colorMatch = /^color\(\s*srgb\s+([^)]+)\)$/.exec(str);
  if (colorMatch) {
    const split = splitSlashAlpha(colorMatch[1]);
    if (!split) return null;
    const tokens = split.coordsPart.split(/\s+/);
    if (tokens.length !== 3) return null;
    const rUnit = parseUnitOrPercent(tokens[0], 1);
    const gUnit = parseUnitOrPercent(tokens[1], 1);
    const bUnit = parseUnitOrPercent(tokens[2], 1);
    if (rUnit === null || gUnit === null || bUnit === null) return null;
    return {
      r: clampByte(rUnit * 255),
      g: clampByte(gUnit * 255),
      b: clampByte(bUnit * 255),
      a: split.alpha,
    };
  }

  // oklab(L a b [/ alpha])
  const oklabMatch = /^oklab\(([^)]+)\)$/.exec(str);
  if (oklabMatch) {
    const split = splitSlashAlpha(oklabMatch[1]);
    if (!split) return null;
    const tokens = split.coordsPart.split(/\s+/);
    if (tokens.length !== 3) return null;
    const L = parseUnitOrPercent(tokens[0], 1);
    const a = parseUnitOrPercent(tokens[1], 0.4);
    const b = parseUnitOrPercent(tokens[2], 0.4);
    if (L === null || a === null || b === null) return null;
    const srgb = oklabToSrgb(clampUnit(L), a, b);
    return { ...srgb, a: split.alpha };
  }

  // oklch(L C H [/ alpha])
  const oklchMatch = /^oklch\(([^)]+)\)$/.exec(str);
  if (oklchMatch) {
    const split = splitSlashAlpha(oklchMatch[1]);
    if (!split) return null;
    const tokens = split.coordsPart.split(/\s+/);
    if (tokens.length !== 3) return null;
    const L = parseUnitOrPercent(tokens[0], 1);
    const C = parseUnitOrPercent(tokens[1], 0.4);
    const hDeg = parseHueDegrees(tokens[2]);
    if (L === null || C === null || hDeg === null) return null;
    const hRad = (hDeg * Math.PI) / 180;
    const a = C * Math.cos(hRad);
    const b = C * Math.sin(hRad);
    const srgb = oklabToSrgb(clampUnit(L), a, b);
    return { ...srgb, a: split.alpha };
  }

  return null;
}

/**
 * Porter-Duff source-over alpha compositing of `fg` over `bg`.
 */
export function compositeOver(fg, bg) {
  const outA = fg.a + bg.a * (1 - fg.a);
  if (outA <= 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / outA,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / outA,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / outA,
    a: outA,
  };
}

/**
 * Computes WCAG 2.x relative luminance in [0, 1] for `{ r, g, b }`.
 */
export function getRelativeLuminance({ r, g, b }) {
  const toLinear = (c8) => {
    const c = clampUnit(c8 / 255);
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Returns true if the color's relative luminance is below the WCAG black/white crossover threshold.
 */
export function isDarkColor(rgba, threshold = 0.17913) {
  return getRelativeLuminance(rgba) < threshold;
}

export function formatRgb({ r, g, b }) {
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

/**
 * Returns `#ffffff` or `#000000` for highest contrast against `colorStr`.
 */
export function getContrastingTextColor(colorStr) {
  const parsed = parseCssColor(colorStr);
  if (!parsed) return '#000000';
  return isDarkColor(parsed) ? '#ffffff' : '#000000';
}

function getAncestorChain(hostEl) {
  const chain = [];
  const docEl = hostEl?.ownerDocument?.documentElement || null;
  let current = hostEl;
  while (current) {
    chain.push(current);
    if (current === docEl) break;
    current = current.parentElement || (current.parentNode && current.parentNode.host) || null;
  }
  if (docEl && chain[chain.length - 1] !== docEl) {
    chain.push(docEl);
  }
  return chain;
}

/**
 * Resolves the effective host theme (`light` | `dark`), background color, and foreground color
 * by walking from the document root down to `hostEl` and inspecting computed styles.
 */
export function resolveHostTheme(hostEl, win = typeof window !== 'undefined' ? window : null) {
  const defaultLightBg = { r: 255, g: 255, b: 255, a: 1 };
  const defaultDarkBg = { r: 18, g: 18, b: 18, a: 1 };

  if (!hostEl || !win || typeof win.getComputedStyle !== 'function') {
    return {
      theme: 'light',
      background: formatRgb(defaultLightBg),
      foreground: 'rgb(0, 0, 0)',
    };
  }

  const chain = getAncestorChain(hostEl);
  const hostStyle = win.getComputedStyle(hostEl);
  const computedScheme = (hostStyle?.colorScheme || '').toLowerCase();
  const prefersDark = Boolean(
    win.matchMedia && win.matchMedia('(prefers-color-scheme: dark)').matches
  );

  let bg = defaultLightBg;
  if (computedScheme.includes('dark') && !computedScheme.includes('light')) {
    bg = defaultDarkBg;
  } else if (computedScheme.includes('dark') && computedScheme.includes('light') && prefersDark) {
    bg = defaultDarkBg;
  }

  let foundExplicitBg = false;
  for (let i = chain.length - 1; i >= 0; i--) {
    const el = chain[i];
    const elStyle = win.getComputedStyle(el);
    const parsedBg = parseCssColor(elStyle?.backgroundColor);
    if (parsedBg && parsedBg.a > 0) {
      bg = compositeOver(parsedBg, bg);
      foundExplicitBg = true;
    }
  }

  const fg = parseCssColor(hostStyle?.color);

  let isDark;
  if (foundExplicitBg) {
    isDark = isDarkColor(bg);
  } else if (fg && !isDarkColor(fg)) {
    isDark = true;
    bg = { r: 24, g: 24, b: 27, a: 1 };
  } else {
    isDark = isDarkColor(bg);
  }

  return {
    theme: isDark ? 'dark' : 'light',
    background: formatRgb(bg),
    foreground: fg ? formatRgb(fg) : (isDark ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)'),
  };
}

/**
 * Observes ancestor attributes, document `<head>` stylesheet swaps, color-scheme media query changes,
 * and document load to emit resolved host theme updates only when values change.
 */
export function observeHostTheme(hostEl, onUpdate, win = typeof window !== 'undefined' ? window : null) {
  if (!hostEl || typeof onUpdate !== 'function' || !win) {
    return () => {};
  }

  let last = null;
  let rafId = null;
  let disposed = false;

  const syncNow = () => {
    rafId = null;
    if (disposed) return;
    const next = resolveHostTheme(hostEl, win);
    if (
      !last ||
      last.theme !== next.theme ||
      last.background !== next.background ||
      last.foreground !== next.foreground
    ) {
      last = next;
      onUpdate(next);
    }
  };

  const scheduleSync = () => {
    if (disposed) return;
    if (typeof win.requestAnimationFrame === 'function') {
      if (rafId !== null) return;
      rafId = win.requestAnimationFrame(syncNow);
    } else {
      syncNow();
    }
  };

  // Initial synchronous evaluation is handled by caller if desired,
  // and schedule one post-paint check so late-applied CSS is caught.
  scheduleSync();

  const Observers = [];
  const chain = getAncestorChain(hostEl);
  const chainSet = new Set(chain);
  const MutationObserverCtor = win.MutationObserver || (typeof MutationObserver !== 'undefined' ? MutationObserver : null);

  if (MutationObserverCtor) {
    const attrObserver = new MutationObserverCtor(scheduleSync);
    for (let i = 0; i < chain.length; i++) {
      try {
        attrObserver.observe(chain[i], { attributes: true });
      } catch {
        // Ignore nodes that cannot be observed
      }
    }
    Observers.push(attrObserver);

    const head = hostEl.ownerDocument?.head;
    if (head) {
      try {
        const headObserver = new MutationObserverCtor(scheduleSync);
        headObserver.observe(head, { childList: true });
        Observers.push(headObserver);
      } catch {
        // Ignore if head cannot be observed
      }
    }
  }

  const mediaQuery = typeof win.matchMedia === 'function'
    ? win.matchMedia('(prefers-color-scheme: dark)')
    : null;

  if (mediaQuery) {
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', scheduleSync);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(scheduleSync);
    }
  }

  const doc = hostEl.ownerDocument;
  const onTransitionEnd = (e) => {
    if (
      (!e || !e.propertyName || e.propertyName === 'background-color' || e.propertyName === 'color' || e.propertyName === 'background') &&
      (!e?.target || chainSet.has(e.target))
    ) {
      scheduleSync();
    }
  };
  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('transitionend', onTransitionEnd);
  }

  const listenLoad = doc && doc.readyState !== 'complete' && typeof win.addEventListener === 'function';
  if (listenLoad) {
    win.addEventListener('load', scheduleSync, { once: true });
  }

  return () => {
    disposed = true;
    if (rafId !== null && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
      rafId = null;
    }
    for (let i = 0; i < Observers.length; i++) {
      Observers[i].disconnect();
    }
    if (mediaQuery) {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', scheduleSync);
      } else if (typeof mediaQuery.removeListener === 'function') {
        mediaQuery.removeListener(scheduleSync);
      }
    }
    if (doc && typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('transitionend', onTransitionEnd);
    }
    if (listenLoad && typeof win.removeEventListener === 'function') {
      win.removeEventListener('load', scheduleSync);
    }
  };
}
