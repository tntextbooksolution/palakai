# SlateBoard — Online Teaching Whiteboard & Video Recording Studio

Cross-platform online teaching whiteboard and technical annotation PWA with:
- True **16:9 (`1920×1080`)** presentation slides & full-bleed 1080p/720p video recording (no black bars)
- Docked **Video Recording Studio** (`Alt+R`) with Whiteboard + Live Ink, Screen/Window/Tab capture, and Webcam PiP bubble
- **Centered Dual-Mono Stereo (`L+R`)** audio pipeline with live **RNNoise AI** denoising, smooth voice gate, **Auto-Calibrate (2s)**, and **10s Voice Test (Before/After)**
- Optional **FFmpeg Post-Record Voice Enhancer** (`Studio` / `Strong` / `Gentle`) when running locally via `server.ts`
- Stylus ink, Ink-to-Shape, KaTeX/MathJax math, STEM graphing, PDF import/export, offline IndexedDB autosave, and PWA install support

## Run Locally

**Prerequisites:** Node.js (and optional FFmpeg for local post-recording audio enhancement)

1. Install dependencies (`.npmrc` sets `legacy-peer-deps=true`):
   ```bash
   npm install
   ```
2. Optional: copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` for AI Studio tools.
3. Run the dev server:
   ```bash
   npm run dev
   ```

## Deploy to Cloudflare Pages (`https://whiteboard.pages.dev/`)

1. Push this repository to GitHub (branch: `main`).
2. In the **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, select the `whiteboard` repository.
3. Use these build settings:
   - **Project name:** `whiteboard` (deploys to `https://whiteboard.pages.dev/`)
   - **Production branch:** `main`
   - **Framework preset:** `Vite` (or `None`)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Included Cloudflare Pages config files:
   - `.npmrc` — ensures `legacy-peer-deps=true` during Cloudflare `npm ci` / `npm install`
   - `wrangler.jsonc` — project name `whiteboard`, `pages_build_output_dir: "./dist"`
   - `public/_redirects` — SPA fallback (`/* /index.html 200`)
   - `public/_headers` — `application/wasm` MIME type for RNNoise WASM, asset caching, and `no-cache` for `/sw.js`

> **Note:** On static Cloudflare Pages hosting, the whiteboard, 1080p recording, live centered L+R stereo audio, RNNoise AI, 10s Voice Test, PDF tools, and PWA work 100% client-side in the browser. Server-only features in `server.ts` (local FFmpeg post-recording audio enhancer `/api/audio/*`, WebSocket classroom sync `/ws`, and Gemini server routes `/api/ai/*`) run only when hosted with the Node server (`npm run dev` / `npm start`).
