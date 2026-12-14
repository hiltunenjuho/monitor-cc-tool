# Copilot Instructions (`monitor-cc-tool`)

## Project Overview
- **App:** Monitor Color Calibration Tool — client-side web app for calibrating PC displays via Intel Graphics Command Center (IGCC) 6 sliders (`brightness.r/g/b` default `38`, `contrast.r/g/b` default `17`, range `0–100`).
- **Hosting:** Static GitHub Pages (`base: '/monitor-cc-tool/'` in `vite.config.ts`). Zero backend; profiles stored in `localStorage`.
- **Language:** All UI text, labels, and code comments must be in **English**.

## Tech Stack & Key Files
- **Stack:** React 19, TypeScript, Vite, Tailwind CSS, Lucide React (`lucide-react` v1+ — do NOT import brand icons like `Github` or `Linkedin` from `lucide-react`; use inline SVGs), `peerjs`, `qrcode.react`, Vitest.
- `src/main.tsx`: Entry point; renders `MobileCameraSensor` when `?cam=<roomId>` is present, otherwise `App`.
- `src/App.tsx`: Desktop setup dashboard, mobile-device notice view (`< lg`), and left-docked `w-[360px]` calibration sidebar over full-viewport color canvas.
- `src/components/WirelessCamera.tsx`: PeerJS WebRTC P2P camera pairing, QR code, setup diagram, live center-frame RGB sampler, and mobile sensor view.
- `src/utils/calibrationEngine.ts` & `src/utils/calibrationEngine.test.ts`: Bright-first, midtone-to-highlight calibration solver and dynamic patch queue.
- `src/utils/phoneProfiles.ts`: Phone brand/series/model sensor bias compensation profiles.
- `src/data/patches.ts`: 9 bright/midtone RGB test patches (no dark/black patches).
- `src/types/calibration.ts`: Shared TypeScript types.

## Coding & Execution Rules
- **Credit Efficiency:** Edit ONLY the files explicitly requested. Skip exploratory searches when file paths are already known.
- **No HEX Codes in UI:** Always show target colors as R, G, B (`0–255`) with stacked RGB bars, never HEX strings.
- **Dark-Room UI Palette:** Dark `#0a0b0d` background, soft off-white text (`text-zinc-100` / `text-zinc-200`, avoid harsh `#ffffff`), and `lime-300` accents.
- **Verification:** Run `npm test` only when `calibrationEngine.ts` or `phoneProfiles.ts` is modified. Otherwise run `npm run build` once after completing all edits.
