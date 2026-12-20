# Orbit Account Manager

Orbit is a dark, organized command center for grouping Roblox accounts and reviewing presence and webhook reports. This repository currently ships a polished front-end demo. It does not sign users into Roblox, run game automation, or claim to fetch live account stats.

## Features

- Email and password sign-in and sign-up screens (demo only)
- Account groups, account directory, status summary, and activity timeline
- Account cards with presence, server, report freshness, and sample stats
- Clear disconnected and missing-report indicators
- Add account and webhook setup flows
- Responsive layout for desktop and mobile
- Local UI state for the current browser session

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Production build: `npm run build`, then `npm start`.

## Deploy to Vercel

Import `DaGoatZayyy/Account-Manager` from GitHub in Vercel. The framework is detected as Next.js; use the repository root and the default build command. Each push to the connected branch will create a deployment.

## Data and integrations

The displayed accounts and reports are illustrative sample data. Adding an account in this version stores it in React state for that page session; it is not persisted or connected to Roblox. The webhook dialog validates a URL and shows a setup confirmation, but does not save secrets or receive requests.

To enable real multi-user sign-in and persistent records, connect an authentication provider and database, then add a server-side report receiver. Keep webhook secrets on the server and accept only the report fields the app needs. Roblox account passwords and session cookies should never be collected by this app. Public Roblox identifiers can be used with supported public presence endpoints, subject to Roblox API access and rate limits.

## Project structure

```text
src/app/page.tsx       Dashboard, demo sign-in, dialogs, and UI state
src/app/globals.css    Responsive dark visual system
src/app/layout.tsx     App shell and metadata
```

## Scripts

- `npm run dev` — local development server
- `npm run build` — production build
- `npm start` — serve the production build

