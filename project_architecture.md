# Monitor Color Calibration Tool — Architecture

- **Frontend (`src/`):** React 19, TypeScript, Vite, Tailwind CSS, Lucide React (`base: '/monitor-cc-tool/'`). Zero backend; 100% client-side.
- **Wireless Camera (`src/components/WirelessCamera.tsx`):** PeerJS WebRTC P2P video stream from mobile (`?cam=<roomId>`) to desktop, with `1.0x–3.0x` zoom, wake lock, and center `20%` HTML5 Canvas RGB averaging.
- **Calibration Engine (`src/utils/calibrationEngine.ts`):** 9 midtone-to-highlight patches (`src/data/patches.ts`), zero-sum channel balancing, highlight clipping protection, and dynamic refinement queue.
- **Sensor Profiles (`src/utils/phoneProfiles.ts`):** Brand/series/model RGB multipliers and shadow lift compensation.
- **QA & CI:** Vitest (`src/utils/calibrationEngine.test.ts`) + GitHub Actions deployment workflow.
