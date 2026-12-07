# YTM Force HD

A Manifest V3 Chromium extension (Chrome & Edge) that automatically plays YouTube Music videos at the highest available quality up to your configured maximum (default: `1080p`), with a quick-override dropdown in YouTube Music's bottom player bar and a synced toolbar popup.

## Features

- **Automatic quality cap**: Selects the highest available resolution up to your target (e.g., if set to `1080p` and a video only offers `144p`, `360p`, `480p`, it picks `480p`).
- **Full standard ladder**: `Max (Highest)`, `2160p (4K)`, `1440p`, `1080p`, `720p`, `480p`, `360p`, `240p`, `144p`, plus `Auto (Off)`.
- **In-page quick dropdown**: Compact pill in YouTube Music's bottom player bar showing the active playing quality (with target cap in the tooltip/menu) to update your target quality going forward.
- **Synced toolbar popup**: Quick dropdown + presets + live tab playback status.
- **Respects one-off native overrides**: Changing quality in YouTube Music's own settings gear menu applies to the current video only; your configured target resumes automatically on the next video.
- **Per-device storage**: Stored locally via `chrome.storage.local` so desktop and laptop devices can keep independent caps.

## Development

Requires **Node.js 22+** (tested on Node v24.21.0) and `npm`.

```bash
# Install dependencies
npm install

# Start dev mode with HMR
npm run dev        # Chrome
npm run dev:edge   # Microsoft Edge

# Production builds (.output/chrome-mv3 and .output/edge-mv3)
npm run build
npm run build:edge
npm run build:all

# Package store-ready ZIPs (.output/*.zip)
npm run zip
npm run zip:edge
npm run zip:all

# Verification
npm test           # Vitest unit tests
npm run typecheck  # TypeScript check
npm run lint       # Biome lint & format check
npm run lint:fix   # Auto-fix Biome issues
```

## Loading Unpacked in Chrome / Edge

1. Run `npm run build` (Chrome) or `npm run build:edge` (Edge).
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select `.output/chrome-mv3` (Chrome) or `.output/edge-mv3` (Edge).
5. Open [YouTube Music](https://music.youtube.com/) and play any video.

## Project Layout

```text
src/
  entrypoints/
    background.ts           # MV3 service worker (initializes default target on install)
    ytm-bridge.content.ts   # MAIN-world bridge talking to #movie_player API
    ytm-ui.content.ts       # ISOLATED-world content script (storage sync + in-page UI)
    popup/                  # Extension toolbar popup (HTML/CSS/TS)
  components/
    player-bar-dropdown.ts  # Shadow DOM compact quality pill & upward dropdown
  lib/
    quality.ts              # Quality ladder, resolution fallback logic, display formatting
    player-controller.ts    # Player state machine (enforcement, native override tracking)
    storage.ts              # Typed browser.storage.local wrapper
    bridge.ts               # Typed MAIN <-> ISOLATED & popup message contracts
public/
  icon/                     # 16, 32, 48, 128px PNG icons
tests/
  quality.test.ts
  player-controller.test.ts
  storage.test.ts
```
