import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCssColor,
  compositeOver,
  getRelativeLuminance,
  isDarkColor,
  getContrastingTextColor,
  resolveHostTheme,
  observeHostTheme,
} from './theme.js';

test('parseCssColor parses transparent and hex formats', () => {
  assert.deepEqual(parseCssColor('transparent'), { r: 0, g: 0, b: 0, a: 0 });
  assert.deepEqual(parseCssColor('#000'), { r: 0, g: 0, b: 0, a: 1 });
  assert.deepEqual(parseCssColor('#fff'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(parseCssColor('#404040'), { r: 64, g: 64, b: 64, a: 1 });

  const rgbaShort = parseCssColor('#f008');
  assert.equal(rgbaShort.r, 255);
  assert.equal(rgbaShort.g, 0);
  assert.equal(rgbaShort.b, 0);
  assert.ok(Math.abs(rgbaShort.a - 0x88 / 255) < 1e-6);

  const rgbaLong = parseCssColor('#11223380');
  assert.equal(rgbaLong.r, 0x11);
  assert.equal(rgbaLong.g, 0x22);
  assert.equal(rgbaLong.b, 0x33);
  assert.ok(Math.abs(rgbaLong.a - 0x80 / 255) < 1e-6);
});

test('parseCssColor parses legacy and Color 4 rgb/rgba strings', () => {
  assert.deepEqual(parseCssColor('rgb(15, 17, 23)'), { r: 15, g: 17, b: 23, a: 1 });
  assert.deepEqual(parseCssColor('rgba(0, 0, 0, 0)'), { r: 0, g: 0, b: 0, a: 0 });
  assert.deepEqual(parseCssColor('rgba(255, 128, 0, 0.5)'), { r: 255, g: 128, b: 0, a: 0.5 });
  assert.deepEqual(parseCssColor('rgb(10 20 30)'), { r: 10, g: 20, b: 30, a: 1 });
  assert.deepEqual(parseCssColor('rgb(10 20 30 / 50%)'), { r: 10, g: 20, b: 30, a: 0.5 });
  assert.deepEqual(parseCssColor('rgb(100% 0% 50% / 0.25)'), { r: 255, g: 0, b: 127.5, a: 0.25 });
});

test('parseCssColor parses color(srgb), oklab(), and oklch()', () => {
  assert.deepEqual(parseCssColor('color(srgb 1 0 0.5 / 0.5)'), { r: 255, g: 0, b: 127.5, a: 0.5 });

  const whiteOklab = parseCssColor('oklab(1 0 0)');
  assert.ok(whiteOklab && Math.round(whiteOklab.r) === 255 && Math.round(whiteOklab.g) === 255 && Math.round(whiteOklab.b) === 255);

  const blackOklch = parseCssColor('oklch(0 0 0)');
  assert.ok(blackOklch && Math.round(blackOklch.r) === 0 && Math.round(blackOklch.g) === 0 && Math.round(blackOklch.b) === 0);

  const darkOklch = parseCssColor('oklch(0.2 0.02 250 / 80%)');
  assert.ok(darkOklch && isDarkColor(darkOklch));
  assert.ok(Math.abs(darkOklch.a - 0.8) < 1e-6);

  assert.equal(parseCssColor('invalid-color'), null);
  assert.equal(parseCssColor(''), null);
});

test('compositeOver handles semi-transparent overlays accurately', () => {
  const white = { r: 255, g: 255, b: 255, a: 1 };
  const halfBlack = { r: 0, g: 0, b: 0, a: 0.5 };
  const result = compositeOver(halfBlack, white);
  assert.equal(Math.round(result.r), 128);
  assert.equal(Math.round(result.g), 128);
  assert.equal(Math.round(result.b), 128);
  assert.equal(result.a, 1);

  const bothTransparent = compositeOver({ r: 0, g: 0, b: 0, a: 0 }, { r: 0, g: 0, b: 0, a: 0 });
  assert.equal(bothTransparent.a, 0);
});

test('luminance, isDarkColor, and getContrastingTextColor match WCAG threshold', () => {
  assert.equal(getRelativeLuminance({ r: 0, g: 0, b: 0 }), 0);
  assert.equal(getRelativeLuminance({ r: 255, g: 255, b: 255 }), 1);
  assert.equal(isDarkColor({ r: 0, g: 0, b: 0, a: 1 }), true);
  assert.equal(isDarkColor({ r: 255, g: 255, b: 255, a: 1 }), false);
  assert.equal(isDarkColor({ r: 46, g: 52, b: 64, a: 1 }), true); // Nord #2e3440
  assert.equal(isDarkColor({ r: 245, g: 238, b: 220, a: 1 }), false); // Sepia #f5eedc

  assert.equal(getContrastingTextColor('#000000'), '#ffffff');
  assert.equal(getContrastingTextColor('#2e3440'), '#ffffff');
  assert.equal(getContrastingTextColor('#ffffff'), '#000000');
  assert.equal(getContrastingTextColor('#f5eedc'), '#000000');
});

function createMockHierarchy(nodes, { prefersDark = false } = {}) {
  // nodes ordered outermost [html, body, ..., host]
  const styleMap = new Map();
  let docEl = null;

  for (let i = 0; i < nodes.length; i++) {
    const el = { parentElement: i > 0 ? nodes[i - 1].el : null, ownerDocument: null };
    if (i === 0) docEl = el;
    nodes[i].el = el;
    styleMap.set(el, {
      backgroundColor: nodes[i].bg || 'rgba(0, 0, 0, 0)',
      color: nodes[i].color || 'rgb(0, 0, 0)',
      colorScheme: nodes[i].colorScheme || 'normal',
    });
  }

  for (const n of nodes) {
    n.el.ownerDocument = { documentElement: docEl };
  }

  const hostEl = nodes[nodes.length - 1].el;
  const mockWin = {
    getComputedStyle: (el) => styleMap.get(el) || {},
    matchMedia: (q) => ({
      matches: q.includes('dark') ? prefersDark : false,
    }),
  };

  return { hostEl, mockWin };
}

test('resolveHostTheme detects BeautifulHugo light and dark themes', () => {
  const light = createMockHierarchy([
    { bg: 'rgba(0, 0, 0, 0)', color: 'rgb(64, 64, 64)' },
    { bg: 'rgb(255, 255, 255)', color: 'rgb(64, 64, 64)' },
    { bg: 'rgba(0, 0, 0, 0)', color: 'rgb(64, 64, 64)' },
  ]);
  assert.deepEqual(resolveHostTheme(light.hostEl, light.mockWin), {
    theme: 'light',
    background: 'rgb(255, 255, 255)',
    foreground: 'rgb(64, 64, 64)',
  });

  const dark = createMockHierarchy([
    { bg: 'rgba(0, 0, 0, 0)', color: 'rgb(255, 255, 255)' },
    { bg: 'rgb(0, 0, 0)', color: 'rgb(255, 255, 255)' },
    { bg: 'rgba(0, 0, 0, 0)', color: 'rgb(255, 255, 255)' },
  ]);
  assert.deepEqual(resolveHostTheme(dark.hostEl, dark.mockWin), {
    theme: 'dark',
    background: 'rgb(0, 0, 0)',
    foreground: 'rgb(255, 255, 255)',
  });
});

test('resolveHostTheme handles Nord, Sepia, semi-transparent overlays, and color-scheme', () => {
  const nord = createMockHierarchy([
    { bg: 'rgb(46, 52, 64)', color: 'rgb(236, 239, 244)' },
    { bg: 'rgba(0, 0, 0, 0)', color: 'rgb(236, 239, 244)' },
  ]);
  assert.equal(resolveHostTheme(nord.hostEl, nord.mockWin).theme, 'dark');
  assert.equal(resolveHostTheme(nord.hostEl, nord.mockWin).background, 'rgb(46, 52, 64)');

  const sepia = createMockHierarchy([
    { bg: 'rgb(245, 238, 220)', color: 'rgb(91, 70, 54)' },
    { bg: 'rgba(0, 0, 0, 0)', color: 'rgb(91, 70, 54)' },
  ]);
  assert.equal(resolveHostTheme(sepia.hostEl, sepia.mockWin).theme, 'light');
  assert.equal(resolveHostTheme(sepia.hostEl, sepia.mockWin).background, 'rgb(245, 238, 220)');

  // Dark translucent overlay over white body -> becomes dark effective background
  const overlay = createMockHierarchy([
    { bg: 'rgb(255, 255, 255)', color: 'rgb(255, 255, 255)' },
    { bg: 'rgba(0, 0, 0, 0.85)', color: 'rgb(255, 255, 255)' },
  ]);
  assert.equal(resolveHostTheme(overlay.hostEl, overlay.mockWin).theme, 'dark');

  // color-scheme: light dark + prefers-color-scheme: dark with no explicit bg
  const schemeDark = createMockHierarchy(
    [{ bg: 'rgba(0, 0, 0, 0)', color: 'rgb(230, 230, 230)', colorScheme: 'light dark' }],
    { prefersDark: true }
  );
  assert.equal(resolveHostTheme(schemeDark.hostEl, schemeDark.mockWin).theme, 'dark');

  // Light foreground text on transparent/image background -> infer dark theme
  const transparentLightFg = createMockHierarchy([
    { bg: 'rgba(0, 0, 0, 0)', color: 'rgb(245, 245, 245)' },
  ]);
  assert.equal(resolveHostTheme(transparentLightFg.hostEl, transparentLightFg.mockWin).theme, 'dark');
  assert.equal(resolveHostTheme(transparentLightFg.hostEl, transparentLightFg.mockWin).background, 'rgb(24, 24, 27)');
});

test('observeHostTheme reacts to ancestor transitionend and cleans up listeners', () => {
  const listeners = new Map();
  let currentBg = 'rgb(255, 255, 255)';
  let currentFg = 'rgb(30, 30, 30)';

  const docEl = { parentElement: null, ownerDocument: null };
  const bodyEl = { parentElement: docEl, ownerDocument: null };
  const hostEl = { parentElement: bodyEl, ownerDocument: null };
  const doc = {
    documentElement: docEl,
    head: null,
    readyState: 'complete',
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
  };
  docEl.ownerDocument = doc;
  bodyEl.ownerDocument = doc;
  hostEl.ownerDocument = doc;

  const mockWin = {
    getComputedStyle: (el) => ({
      backgroundColor: el === bodyEl ? currentBg : 'rgba(0, 0, 0, 0)',
      color: currentFg,
      colorScheme: 'normal',
    }),
    matchMedia: null,
  };

  const updates = [];
  const stop = observeHostTheme(hostEl, (u) => updates.push(u), mockWin);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].theme, 'light');

  // Simulate CSS background-color transition completing on bodyEl
  currentBg = 'rgb(17, 19, 24)';
  currentFg = 'rgb(230, 237, 243)';
  for (const fn of listeners.get('transitionend') || []) {
    fn({ propertyName: 'background-color', target: bodyEl });
  }
  assert.equal(updates.length, 2);
  assert.equal(updates[1].theme, 'dark');
  assert.equal(updates[1].background, 'rgb(17, 19, 24)');

  // Unrelated property transition should be ignored
  currentBg = 'rgb(255, 255, 255)';
  for (const fn of listeners.get('transitionend') || []) {
    fn({ propertyName: 'width', target: bodyEl });
  }
  assert.equal(updates.length, 2);

  stop();
  assert.equal(listeners.get('transitionend')?.size || 0, 0);
});
