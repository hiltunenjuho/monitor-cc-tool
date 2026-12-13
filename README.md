# Monitor Color Calibration Tool

Client-side React, TypeScript, and Vite web application for calibrating PC
displays using a smartphone camera and adjusting channel-specific brightness
and contrast sliders in **Intel Graphics Command Center (IGCC)**.

The live application is hosted on GitHub Pages at
[hiltunenjuho.github.io/monitor-cc-tool](https://hiltunenjuho.github.io/monitor-cc-tool).

## Screenshots

Application screenshots are not available yet.

## Features

- Guides the user through dark-room setup, Windows sRGB profile checks, and
  Intel Graphics Command Center baseline verification
- Supports **Wireless Phone Camera Mode** via QR code pairing and peer-to-peer
  WebRTC streaming (`PeerJS`), sampling live center-frame RGB values with
  Spacebar capture and adjustable camera zoom
- Supports **Manual RGB Entry** as a standalone fallback using any mobile RGB
  color-meter app
- Applies phone brand/model sensor bias compensation and runs an iterative,
  dynamic calibration solver targeting IGCC's 6 channel sliders (Red, Green, and
  Blue Brightness and Contrast)
- Protects against highlight clipping, primary/secondary color bleed, and
  near-black shadow crush
- Persists calibrated display profiles locally in browser `localStorage` for
  multi-monitor setups

## Stack and Layout

- React 19, TypeScript, Vite, Tailwind CSS, Lucide React, and Vitest
- `PeerJS` and `qrcode.react` for browser-to-browser wireless camera streaming
- `src/App.tsx`: multi-phase calibration workflow, sidebar UI, and live canvas
- `src/components/WirelessCamera.tsx`: QR pairing and mobile sensor sender view
- `src/utils/calibrationEngine.ts`: deterministic IGCC slider solver and
  dynamic patch queue generator
- `src/utils/phoneProfiles.ts`: camera sensor bias compensation profiles
- `src/data/patches.ts`: target RGB test patch definitions
- `.github/workflows/deploy.yml`: automated GitHub Pages build and deployment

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

The repository includes `.github/workflows/deploy.yml`, which runs tests and
builds the static `dist/` bundle with `base: '/monitor-cc-tool/'` on pushes to
`main`, deploying automatically to GitHub Pages.

## License

Monitor Color Calibration Tool is licensed under the [MIT License](LICENSE).
