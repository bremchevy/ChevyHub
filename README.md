# Chevy Hub

Native-feeling iOS Home Screen PWA for running your AI and search APIs from iPhone. Keys stay in Vercel Environment Variables and never ship to the browser.

## Features

- Four-tab standalone PWA: Chat, Compare, Exa Search, Hub
- Server-side routes: `/api/chat`, `/api/compare`, `/api/exa`, `/api/status`, `/api/auth/pin`
- Optional `APP_PIN` lock with an HTTP-only HMAC-signed session cookie
- Providers: Adaption Labs, Inferway, OmniAI, Google Gemini, hcnsec.cn, Exa, AgentPhone, Retell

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

Set the variables from `.env.example` in the Vercel project, deploy, then open the site in Safari and use **Share → Add to Home Screen**.
