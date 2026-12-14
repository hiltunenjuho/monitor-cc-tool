# Monitor Color Calibration Tool

Client-side React, TypeScript, and Vite web application for calibrating Windows
PC displays using a smartphone camera and tuning the six channel-specific
brightness and contrast sliders in **Intel Graphics Command Center (IGCC)**.

The live application is hosted on GitHub Pages at
[hiltunenjuho.github.io/monitor-cc-tool](hiltunenjuho.github.io/monitor-cc-tool).

## Screenshots

Application screenshots are not available yet.

## Features

- **3-Language Localization (`EN`, `FI`, `RU`):** Automatically detects browser
  language preferences (including Russian fallback for Cyrillic locales) with
  a persistent header language switcher
- **Interactive Setup & Built-in Step-by-Step Guides:** Guides the user through
  dark-room preparation, Windows Night Light and `sRGB IEC61966-2.1` profile
  verification, and IGCC baseline checks via inline `"How?"` guide modals and a
  3D isometric camera framing diagram
- **Wireless Phone Camera Mode (WebRTC + QR):** Pairs a smartphone browser
  peer-to-peer via `PeerJS` with no mobile app installation required, featuring
  adjustable `1.0x–3.0x` zoom, live center-frame `20%` RGB canvas sampling, and
  `Spacebar` capture
- **Manual RGB Entry Fallback:** Supports standalone calibration using any
  mobile RGB color-meter application
- **3-Tier Phone Sensor Compensation (`Brand → Series → Model`):** Normalizes
  known camera sensor and ISP color biases across major Apple, Samsung, Google
  Pixel, OnePlus, Xiaomi/Redmi/Poco, Motorola, Nothing, Sony, and Honor devices
- **Bright-First Iterative Calibration Engine:** Uses a focused 9-patch
  midtone-to-highlight sequence (avoiding dark-room backlight bleed noise),
  detects dominant-channel bleed on primaries, protects near-white highlights
  from clipping, and dynamically re-measures problem patches until channel
  balance converges
- **Multi-Monitor Profile Persistence:** Saves, loads, copies, and manages
  calibrated IGCC profiles locally in browser `localStorage`, automatically
  adapting setup instructions when resuming from a saved profile
- **Desktop-First Responsive Architecture:** Provides a centered 3-column
  workspace on desktop and a dedicated informational landing view on mobile
  screens (while `?cam=<roomId>` opens the full-screen mobile camera sensor)

## Stack and Layout

- React 19, TypeScript, Vite, Tailwind CSS, Lucide React, and Vitest
- `PeerJS` and `qrcode.react` for browser-to-browser wireless camera streaming
- `src/App.tsx`: 3-column setup dashboard, setup guide modals, mobile landing
  view, and left-docked calibration sidebar over a full-viewport color canvas
- `src/components/WirelessCamera.tsx`: QR pairing card, 3D isometric framing
  diagram, live center-frame RGB sampler, and mobile camera sensor view
- `src/utils/calibrationEngine.ts` & `src/utils/calibrationEngine.test.ts`:
  upward-biased IGCC slider solver, bleed detector, and dynamic patch queue
- `src/utils/phoneProfiles.ts`: 3-tier phone brand/series/model sensor profiles
- `src/i18n/translations.ts`: English, Finnish, and Russian translations and
  browser locale detection
- `src/data/patches.ts`: 9 midtone-to-highlight RGB test patch definitions
- `.github/workflows/deploy.yml`: automated GitHub Pages test, build, and
  deployment workflow

## Requirements

Use Node.js 22 LTS (or another Vite-compatible Node.js release) and npm. No
backend server or database is required.

## Local development

Install dependencies and start the development server:

```powershell
npm install
npm run dev
```

Open `http://localhost:5173/monitor-cc-tool/`.

Note on Wireless Phone Camera Mode: mobile browsers require a secure `HTTPS`
origin to access the rear camera. When testing locally over `http://` on a
LAN IP, use Manual RGB Entry or test Wireless Camera Mode against the live
`HTTPS` GitHub Pages deployment.

## Test, Build, and Lint

```powershell
npm test
npm run lint
npm run build
```

## GitHub Actions and Deployment

The repository includes `.github/workflows/deploy.yml`, which runs `npm test`
and builds the static `dist/` bundle with `base: '/monitor-cc-tool/'` on
pushes to `main`, deploying automatically to GitHub Pages.

## License

Monitor Color Calibration Tool is licensed under the [MIT License](LICENSE).
