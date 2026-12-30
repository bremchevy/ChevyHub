# Chevy Hub

Native-feeling iOS Home Screen PWA for running your AI and search APIs from iPhone. Keys stay in Vercel Environment Variables and never ship to the browser.

## Features

- Four-tab standalone PWA: Chat, Compare, Exa Search, Hub
- Server-side routes: `/api/chat`, `/api/compare`, `/api/exa`, `/api/status`, `/api/auth/pin`, `/api/logs`, `/api/devin`, `/api/devin/message`, `/api/mobilerun`, `/api/idle-acres`, `/api/airc20`, `/api/dial`, `/api/webfetch`
- `APP_PIN` lock with an HTTP-only HMAC-signed session cookie. Routes that spend money or act (Devin create/follow-up, Web Fetch) fail closed with 503 until `APP_PIN` is set
- Chat providers: Adaption Labs, Inferway, OmniAI, Google Gemini, hcnsec.cn
- Search/logs: Exa, AgentPhone, Retell
- Hub panels: Devin sessions (list/create/follow-up; new sessions blocked until the failed-payment billing issue resolves), Mobilerun read-only devices/task status, Idle Acres read-only observe/survey/diary/plan status, AIRC20 status only (mint tools blocked), Dial account/numbers/usage/messages (no number provisioned yet), Web Fetch readable-text extraction with SSRF guards

## Not implanted

- Delphi and Jinxo: closed, staying closed.
- Gmail, Google Drive, Instagram, Postiz, Vercel: these are Muse OAuth connections, not transferable API keys. Implanting them needs their own OAuth apps (phase 2).
- CapCut and Google Vids credits: no API key exists for them.
- Photon: no API key in our records.
- Scrapling: local-only, cannot run on Vercel. Web Fetch is the stand-in.

## Local setup

```bash
cp .env.example .env.local
npm install
npm run icons
npm run dev
```

## Scripts

- `npm run dev` — local server
- `npm run lint` — ESLint
- `npm run typecheck` — TypeScript
- `npm test` — unit tests
- `npm run build` — production build

## Vercel

Set the variables from `.env.example` in the Vercel project (including `APP_PIN`), deploy, then open the site in Safari and use **Share → Add to Home Screen**.
