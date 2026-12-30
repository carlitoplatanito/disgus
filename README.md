# 🤮 Disgus

![Workflow](https://github.com/carlitoplatanito/disgus/actions/workflows/main.yml/badge.svg)
![npm version](https://img.shields.io/npm/v/disgus.svg)

A commenting system for your blog or website based on
[Nostr](https://github.com/nostr-protocol/nostr) open protocol. It's like Disqus
but Nostier...

Live demos available at https://disgus.it ([Light Theme](https://disgus.it/light.html) · [Dark Theme](https://disgus.it/dark.html)).

## Requirements

Must have a Nostr `pubkey` and `relay`.

NIP07 compatible browser plug-in for login.

## Usage

### Web Component (recommended)

Place a `<disgus-comments>` element where you want comments to appear:

```html
<disgus-comments
  pubkey="YOUR_NOSTR_PUBKEY"
  relays="wss://relay1.com,wss://relay2.com"
></disgus-comments>

<script src="https://unpkg.com/disgus" data-disgus></script>
```

No separate CSS file needed -- styles are bundled inline.

### Single script tag (with data attributes)

Or use a script tag with `data-disgus` and `data-*` attributes. No meta tags
needed:

```html
<div id="disgus"></div>

<script
  src="https://unpkg.com/disgus"
  data-disgus
  data-pubkey="YOUR_NOSTR_PUBKEY"
  data-relays="wss://relay1.com,wss://relay2.com"
>
</script>
```

### Legacy (meta tags)

Still works with `<meta>` tags for sites that prefer declarative config in the
`<head>`:

```html
<meta property="nostr:pubkey" content="YOUR_NOSTR_PUB_KEY" />
<meta property="nostr:relay" content="wss://relay1.com" />
<meta property="nostr:relay" content="wss://relay2.com" />

<div id="disgus"></div>

<script src="https://unpkg.com/disgus"></script>
```

Config priority: Web Component attributes > `data-*` attributes > meta tags >
defaults.

## How it works

Every page/author gets a Nostr note/event created by a random user when posting
the first response.

This event becomes the 'root' note for all the other responses in the thread.

Offers NIP-07 for login or just type a name to post as a **Rando** (non-NIP05
verified temp guest account).

> If you have the same relays set on Damus or whatever other Nostr client you
> will be able to see replies, etc. The 'author' user will get alerts as they
> are tagged in the root post as well.

### Sign-in and key storage

| Method | What is saved in the browser |
| --- | --- |
| Extension (NIP-07) | Public key only |
| Passkey | Private key, encrypted by the passkey; unlock it again after a reload |
| Private Key | Nothing; the key is forgotten when the page reloads |
| Random Guest | The guest's throwaway private key, unencrypted, so the guest keeps their identity |

Any script on the host page could read a key while it is being typed, so prefer
an extension or passkey.

### Verified badge

The badge appears only when the domain in a commenter's NIP-05 name confirms
their public key. Each reader's browser contacts that domain directly, so the
domain sees the reader's IP address and must send
`Access-Control-Allow-Origin: *` for the check to succeed.

## Configuration

| Option             | Web Component attr                             | data-* attr     | Meta tag                 |
| ------------------ | ---------------------------------------------- | --------------- | ------------------------ |
| Pubkey             | `pubkey`                                       | `data-pubkey`   | `nostr:pubkey`           |
| Relays (comma-sep) | `relays`                                       | `data-relays`   | `nostr:relay` (multiple) |
| Event ID           | `event-id`                                     | `data-event-id` | `nostr:event_id`         |
| Disable Guest      | `disable-guest`                                | `data-disable-guest` | `nostr:disable_guest` |
| Canonical URL      | Auto (og:url / link[rel=canonical] / location) |                 | `og:url`                 |
| Title              | Auto (og:title / document.title)               |                 | `og:title`               |

> If no relays are configured, Disgus falls back to the built-in defaults in `src/helpers/default-relays.json`. You can verify and refresh those defaults against the NIP-66 relay directory with `npm run test:relays`.

## Theming & Customization

Disgus encapsulates its styles inside Shadow DOM so it never leaks resets onto your page or breaks headings, lists, or site styles. By default it inherits your site's `font-family` and text `color`, and automatically detects your effective background color and light/dark mode (including runtime toggles such as `data-theme="dark"` or `prefers-color-scheme`).

Preview the interactive demos at [disgus.it](https://disgus.it) (source in `docs/`):
- [Light Theme Demo](https://disgus.it/light.html) (editorial serif layout with runtime dark-mode toggle)
- [Dark Theme Demo](https://disgus.it/dark.html) (dark developer blog with live CSS variable overrides)

### CSS Custom Properties

Set any `--disgus-*` variable on `:root`, an ancestor element, or `disgus-comments` directly:

| Variable | Default | Purpose |
| --- | --- | --- |
| `--disgus-font-family` | `inherit` | Font family inside the widget |
| `--disgus-text` | `inherit` | Primary text color |
| `--disgus-bg` | `transparent` | Host container background |
| `--disgus-text-muted` | 72% `currentColor` | Secondary text, timestamps, placeholders |
| `--disgus-link` | `inherit` | Author and event link color |
| `--disgus-surface` | 4% `currentColor` | Comment form surface |
| `--disgus-surface-secondary` | 8% `currentColor` | Form toolbar and avatar placeholder surface |
| `--disgus-hover-bg` | 10% `currentColor` | Hover background for buttons and menu items |
| `--disgus-border` | 24% `currentColor` | Borders, dividers, and avatar rings |
| `--disgus-border-strong` | 50% `currentColor` | Focused input border |
| `--disgus-focus-ring` | `currentColor` | Keyboard `:focus-visible` outline color |
| `--disgus-radius` | `0.375rem` | Border radius for form, buttons, and menu |
| `--disgus-accent` | Detected host foreground | Accent background for primary buttons |
| `--disgus-accent-text` | Auto-contrasted | Text color over `--disgus-accent` |
| `--disgus-button-bg` | `var(--disgus-accent)` | Primary button background override |
| `--disgus-button-text` | `var(--disgus-accent-text)` | Primary button text override |
| `--disgus-menu-bg` | Opaque host background | Dropdown menu background |
| `--disgus-verified` | `#7c3aed` / `#c084fc` | NIP-05 verified badge color |

### Shadow Parts (`::part()`)

For element-level overrides, style exposed parts with `disgus-comments::part(<name>)`:
`container`, `header`, `menu`, `form`, `textarea`, `toolbar`, `button`, `comments`, `empty`, and `comment`.

## Development

```sh
npm start       # Vite dev server with HMR
npm run build     # Build for production
npm run preview   # Serve the built demo via HTTP (open http://localhost:4173)
```

The demo page at `/dist/index.html` uses the built `<disgus-comments>` web
component and works from `file://` or any HTTP server. Running `npm run build`
also generates `docs/disgus.js` (gitignored) for locally previewing the `docs/`
demo pages; GitHub Pages builds it automatically on deployment.

## Work In Progress

More features coming -- open a ticket, pull request or hit me on Nostr
(_@carlitoplatanito.com)
