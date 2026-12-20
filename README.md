# Orbit Account Manager

Orbit is a dark, organized command center for grouping Roblox accounts and reviewing public profile data and webhook reports. Authentication and user-owned records use Supabase.

## Features

- Supabase email and password sign-in and sign-up, including email confirmation
- Account groups, account directory, status summary, and activity timeline
- Account cards with webhook status, server, report freshness, and current report stats
- Clickable account details with profile, avatar, account age, friends, and followers from Roblox APIs
- Username-to-user-ID lookup through Roblox when adding an account
- Automatic report refresh every 30 seconds
- Clear disconnected and missing-report indicators
- Add account and webhook setup flows
- Responsive layout for desktop and mobile
- Persistent groups, tracked public Roblox identifiers, and incoming reports
- One-time webhook URLs with SHA-256 hashed tokens

## Run locally

Requirements: Node.js 20 or newer, a Supabase project, and its publishable key.

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env.local`, then set `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and the server-only `SUPABASE_SECRET_KEY`. The URL in the example points at the Orbit project supplied for this repo. The secret key is required for webhook provisioning and report ingestion. Never expose it as a `NEXT_PUBLIC_` variable.

Apply the SQL files in `supabase/migrations` in timestamp order in the Supabase SQL Editor. They create account, group, webhook, and report tables with row-level security policies, set signed-in ownership defaults, and support both account-scoped and all-account webhooks. In Supabase Auth URL Configuration, add the local URL `http://localhost:3000/auth/callback` and your production callback URL. Enable email/password auth. If you enable GitHub sign-in in the UI, configure the GitHub provider in Supabase Auth too.

Open http://localhost:3000. Production build: `npm run build`, then `npm start`.

## Deploy to Vercel

Import `DaGoatZayyy/Account-Manager` from GitHub in Vercel. The framework is detected as Next.js; use the repository root and the default build command. Each push to the connected branch will create a deployment.

## Data and integrations

Accounts are tracked by public Roblox username and user ID. A webhook can be scoped to one account or all accounts. An all-account webhook matches the report's player name to a tracked username, case-insensitively. Reports are submitted to its generated URL. The endpoint accepts flat JSON like this:

```json
{
  "status": "online",
  "game": "Murder Mystery 2",
  "server": "056473f5",
  "level": 28,
  "playerStatus": "Playing",
  "runtimeSeconds": 300,
  "sessionFarmed": 120,
  "perHour": 600,
  "sinceLastReport": 30,
  "allTimeFarmed": 4975
}
```

It also accepts a Discord-style embed payload with an `embeds[0]` object containing a `title`, `description`, and `fields` named `Player`, `Server`, `Session`, `Per hour`, `Since last report`, `All-time farmed`, `Level`, `Status`, and `Runtime`.

Allowed `status` values are `online`, `offline`, and `disconnected`. `error` may contain a short explanation for a disconnected account. Send reports with `POST` and `Content-Type: application/json`. The URL includes a random secret; the database stores only its SHA-256 hash. Rotate or delete the endpoint if the URL is exposed.

The app fetches usernames, profiles, avatar headshots, and public friend/follower counts through Roblox endpoints. Those profile responses are cached for five minutes; webhook reports refresh every 30 seconds. Roblox now requires authentication for its user-presence endpoint, so online/game status in Orbit comes from the report webhook. The app does not collect Roblox passwords or session cookies. The Supabase secret key bypasses RLS, so it is used only in server-side webhook routes and must be stored in trusted environment settings.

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

