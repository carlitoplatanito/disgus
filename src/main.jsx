import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import injectStyles from './index.css?inline'
import { resolveHostTheme, observeHostTheme } from './helpers/theme'
import { resolveRelays } from './helpers/relays'

function getHostWindow() {
  try {
    if (window.top && window.top.document) {
      return window.top;
    }
  } catch {
    // Cross-origin iframe / restricted WebView: fall back to current window
  }
  return window;
}

const win = getHostWindow();
const doc = win.document;

let sharedStyleSheet = null;
function getSharedStyleSheet() {
  if (sharedStyleSheet) return sharedStyleSheet;
  if (typeof CSSStyleSheet !== 'undefined' && typeof CSSStyleSheet.prototype.replaceSync === 'function') {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(injectStyles);
      sharedStyleSheet = sheet;
      return sharedStyleSheet;
    } catch {
      return null;
    }
  }
  return null;
}

function attachStylesToShadow(shadowRoot) {
  const sheet = getSharedStyleSheet();
  if (sheet && 'adoptedStyleSheets' in shadowRoot) {
    try {
      if (!shadowRoot.adoptedStyleSheets.includes(sheet)) {
        shadowRoot.adoptedStyleSheets = [...shadowRoot.adoptedStyleSheets, sheet];
      }
      return;
    } catch {
      // Fall back to <style> injection inside the shadow root
    }
  }

  if (!shadowRoot.querySelector('style[data-disgus-styles]')) {
    const ownerDoc = shadowRoot.ownerDocument || doc;
    const style = ownerDoc.createElement('style');
    style.setAttribute('data-disgus-styles', '');
    style.textContent = injectStyles;
    shadowRoot.appendChild(style);
  }
}

function prepareMountTarget(hostEl) {
  let shadowHost = hostEl;
  let shadowRoot = hostEl.shadowRoot;

  if (!shadowRoot) {
    try {
      shadowRoot = hostEl.attachShadow({ mode: 'open' });
    } catch {
      const ownerDoc = hostEl.ownerDocument || doc;
      let fallbackHost = hostEl.querySelector(':scope > .disgus-shadow-host');
      if (!fallbackHost) {
        fallbackHost = ownerDoc.createElement('div');
        fallbackHost.className = 'disgus-shadow-host';
        hostEl.appendChild(fallbackHost);
      }
      shadowHost = fallbackHost;
      shadowRoot = fallbackHost.shadowRoot || fallbackHost.attachShadow({ mode: 'open' });
    }
  }

  attachStylesToShadow(shadowRoot);

  let container = shadowRoot.querySelector('.disgus-root');
  if (!container) {
    const ownerDoc = shadowRoot.ownerDocument || doc;
    container = ownerDoc.createElement('div');
    container.className = 'disgus-root';
    shadowRoot.appendChild(container);
  }

  return { shadowHost, container };
}

function applyThemeToContainer(container, { theme, background, foreground }) {
  container.setAttribute('data-theme', theme);
  container.style.setProperty('--_disgus-detected-bg', background);
  container.style.setProperty('--_disgus-detected-fg', foreground);
}

function getMetaContent(property) {
  return doc.querySelector(`meta[property="${property}"]`)?.getAttribute('content');
}

function getMetaContents(property) {
  return Array.from(doc.querySelectorAll(`meta[property="${property}"]`)).map(r => r.getAttribute('content'));
}

function readConfig() {
  const script = doc.querySelector('script[data-disgus]');
  const scriptDisableGuest = script?.hasAttribute('data-disable-guest')
    ? script.getAttribute('data-disable-guest') !== 'false'
    : false;

  const metaDisableGuest = getMetaContent('nostr:disable_guest') === 'true'
    || getMetaContent('disgus:disable_guest') === 'true';

  return {
    relays: resolveRelays(
      script?.getAttribute('data-relays'),
      getMetaContents('nostr:relay')
    ),
    pubkey: script?.getAttribute('data-pubkey')
      || getMetaContent('nostr:pubkey')
      || false,
    event_id: script?.getAttribute('data-event-id')
      || getMetaContent('nostr:event_id')
      || false,
    disable_guest: scriptDisableGuest || metaDisableGuest || false,
    canonical: getMetaContent('og:url')
      || doc.querySelector('link[rel="canonical"]')?.href
      || doc.location.href,
    title: getMetaContent('og:title')
      || doc.title,
  };
}

function mountApp(domRoot, overrides = {}) {
  const { shadowHost, container } = prepareMountTarget(domRoot);
  const hostWin = shadowHost.ownerDocument?.defaultView || win;

  applyThemeToContainer(container, resolveHostTheme(shadowHost, hostWin));
  const stopObservingTheme = observeHostTheme(
    shadowHost,
    (nextTheme) => applyThemeToContainer(container, nextTheme),
    hostWin
  );

  const config = {
    domRoot: container,
    ...readConfig(),
    ...Object.fromEntries(Object.entries(overrides).filter(([, v]) => v != null)),
    ...win.disgusConfig,
  };
  config.domRoot = container;
  config.relays = resolveRelays(config.relays);

  const root = ReactDOM.createRoot(container);
  root.render(
    <React.StrictMode>
      <App config={config} />
    </React.StrictMode>,
  );

  return () => {
    stopObservingTheme();
    root.unmount();
  };
}

// ---- Web Component ----
class DisgusComments extends HTMLElement {
  connectedCallback() {
    if (this._cleanup) return;

    const disableGuestAttr = this.getAttribute('disable-guest');
    const disable_guest = this.hasAttribute('disable-guest')
      ? disableGuestAttr !== 'false'
      : undefined;

    this._cleanup = mountApp(this, {
      pubkey: this.getAttribute('pubkey') || undefined,
      relays: this.getAttribute('relays')?.split(',').map(r => r.trim()),
      event_id: this.getAttribute('event-id') || undefined,
      disable_guest,
    });
  }

  disconnectedCallback() {
    if (this._cleanup) {
      this._cleanup();
      this._cleanup = null;
    }
  }
}

if (!customElements.get('disgus-comments')) {
  customElements.define('disgus-comments', DisgusComments);
}

// ---- Legacy auto-init ----
function initLegacy() {
  const legacyRoot = doc.getElementById('disgus');
  if (legacyRoot && !legacyRoot.dataset.disgusMounted) {
    legacyRoot.dataset.disgusMounted = 'true';
    mountApp(legacyRoot);
  }
}

if (doc.readyState === 'loading') {
  doc.addEventListener('DOMContentLoaded', initLegacy, { once: true });
} else {
  initLegacy();
}
