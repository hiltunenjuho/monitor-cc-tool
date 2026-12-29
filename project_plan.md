# Monitor Color Calibration Tool — Project Plan

## Purpose & Target
Client-side web application for calibrating Windows PC displays and tuning the six channel-specific Brightness and Contrast sliders in **Intel Graphics Command Center (IGCC)** using a smartphone camera (WebRTC + QR) or manual RGB entry, without expensive hardware colorimeters.

## Current Status
**Live & Feature-Complete** on GitHub Pages (`hiltunenjuho.github.io/monitor-cc-tool/`).
- 3-language localization (`EN`, `FI`, `RU`).
- Wireless P2P phone camera mode via `PeerJS` + QR code + 3D isometric framing diagram.
- 3-tier phone sensor bias compensation (`Brand -> Series -> Model`) and bright-first 9-patch calibration solver.
- Multi-monitor profile persistence in `localStorage`.
