# Sudoku Dominion — Tactical Grid Warfare

**Sudoku Dominion** is a visually distinctive multiplayer and campaign Sudoku web game combining pure unique-solution logical deduction with real-time shared-grid territory control (*Dominion Control*), a sawtooth-paced **100-level biome campaign**, **10 reactive Boss Encounters**, **8 Focus-powered Tactical Glyph cards**, **5 accessible Board Skins**, and a **procedural Web Audio harmonic synthesizer**.

- **Live Web App (Cloudflare Workers + Durable Objects):** `https://sudoku-dominion.wizbob20.workers.dev`
- **Full Game Design & Technical Architecture Spec:** [`docs/GAME_DESIGN.md`](./docs/GAME_DESIGN.md)

---

## Architecture: Split Cloudflare + Supabase Responsibilities

Rather than forcing stateful <20ms game loops onto database pub/sub or rebuilding social presence from scratch on edge KV, **Sudoku Dominion** splits responsibilities cleanly between **Cloudflare** and **Supabase**:

### 1. Cloudflare (`wrangler.jsonc` + `src/worker/`)
- **Cloudflare Workers Static Assets:** Hosts and serves the compiled React 19 + TypeScript + Vite SPA globally at the edge with SPA fallback routing (`not_found_handling: "single-page-application"`).
- **Workers HTTP & WebSocket Router (`src/worker/index.ts`):** Handles `/api/health`, `POST /api/rooms` (6-character Private Room creation), `/api/ws/match/:roomCode`, and `/api/ws/queue` with structured JSON observability logs and traces enabled.
- **`MatchRoomDO` (`src/worker/MatchRoomDO.ts`):** SQLite-backed Cloudflare Durable Object (one isolated instance per room) using the **WebSocket Hibernation API**:
  - Generates deterministic unique-solution puzzles and holds the **9×9 solution strictly server-side** (never transmitted to client browsers, eliminating DevTools solution peeking).
  - Validates every move, calculates 3×3 Sector Majority & Triad Resonance bonuses, enforces anti-guess Overheat Lockouts, executes Tactical Card effects and cooldowns, runs AI Rival Bot sparring via Durable Object `alarm()` ticks, and posts SHA-256 secret-authenticated Ranked MMR settlements to Supabase.
- **`MatchmakingDO` (`src/worker/MatchmakingDO.ts`):** Pairs players in Public Casual and Ranked MMR queues over WebSockets and provisions fresh `MatchRoomDO` arenas.

### 2. Supabase (`supabase/migrations/` + `src/client/services/supabaseClient.ts`)
- **Postgres + Row-Level Security (RLS) + Hardened RPCs:**
  - `profiles`: Player handles, `SD-XXXXXX` Friend Codes, Ranked Elo/MMR (`rating`, `rank_tier`), win/loss records, unlocked skin preferences, and 3-card Tactical Deck loadouts.
  - `campaign_progress`: Per-level star ratings (`1–3`), fastest clear times, high scores, and Boss defeats across Levels 1–100 (merged seamlessly with `localStorage` for instant offline-capable play).
  - `friendships` & `match_invites`: Friend requests and live room challenge invitations.
  - `match_history`: Immutable multiplayer match ledger settled by `MatchRoomDO` via `settle_multiplayer_match` (authenticated against `public.system_config.worker_settlement_secret`).
- **Supabase Realtime (`Presence` + `Postgres Changes`):**
  - `lobby:online` channel tracks which friends and lobby players are currently online and what mode/level they are playing, and pushes instant **Incoming Duel Challenge** toasts with 1-click room entry.

---

## Repository Structure

```text
sudoku-dominion/
├── docs/
│   └── GAME_DESIGN.md               # Complete Game Design Document & Architecture Plan
├── supabase/
│   └── migrations/
│       └── 0001_initial_schema.sql  # Postgres tables, RLS policies, Realtime & RPCs
├── src/
│   ├── shared/                      # Isomorphic TypeScript logic shared by Browser & Worker
│   │   ├── types.ts                 # Domain models & WebSocket wire protocol
│   │   ├── sudokuEngine.ts          # Mulberry32 PRNG, unique-solution generator & logic tutor
│   │   ├── cards.ts                 # 8 Tactical Glyph cards & Ranked deck fairness validator
│   │   ├── campaignData.ts          # 100 sawtooth-paced levels across 5 biomes + 10 Bosses
│   │   ├── skins.ts                 # 5 Board Skins & harmonic timbre mappings
│   │   └── __tests__/engine.test.ts # Vitest unit suite for engine, campaign & deck rules
│   ├── worker/                      # Cloudflare Worker & Durable Objects
│   │   ├── index.ts                 # API router & WebSocket upgrade gateway
│   │   ├── MatchRoomDO.ts           # Authoritative SQLite-backed PvP & Bot-Sparring room
│   │   └── MatchmakingDO.ts         # Casual & Ranked MMR matchmaking queue coordinator
│   └── client/                      # React 19 + TypeScript + Web Audio SPA
│       ├── main.tsx
│       ├── App.tsx                  # Root shell, theme manager, deep links & invite toast
│       ├── audio/soundEngine.ts     # Procedural Web Audio API pentatonic synthesizer
│       ├── services/
│       │   ├── supabaseClient.ts    # Profile sync, friends, Presence & Ranked leaderboards
│       │   └── multiplayerSocket.ts # Hibernation-aware WebSocket client
│       ├── styles/index.css         # 5-biome CSS token system & tactile micro-animations
│       └── components/              # SudokuBoard, NumberPad, TacticalDeckBar, Views & HUDs
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── wrangler.jsonc
```

---

## Local Setup & Development

### Prerequisites
- **Node.js 22+** and `npm`
- A Supabase project (already configured in `wrangler.jsonc` & `src/client/services/supabaseClient.ts` with publishable key)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Local Worker Secret
Copy `.dev.vars.example` to `.dev.vars`:
```bash
cp .dev.vars.example .dev.vars
```
Generate a secret string for `WORKER_SETTLEMENT_SECRET` and store its SHA-256 hex hash in Supabase `public.system_config` under `key = 'worker_settlement_secret'`.

### 3. Generate Cloudflare Runtime & Binding Types
Whenever `wrangler.jsonc` bindings change, regenerate `worker-configuration.d.ts`:
```bash
npm run cf-typegen
```

### 4. Run Local Full-Stack Dev Server (Vite + Cloudflare Worker + Durable Objects)
```bash
npm run dev
```
The `@cloudflare/vite-plugin` runs both the React HMR frontend and local SQLite-backed `MatchRoomDO` / `MatchmakingDO` Durable Objects inside `workerd` on the same port. Open two browser tabs to test live 1v1 matchmaking or private room codes locally!

### 5. Run Tests & Production Build
```bash
npm test
npm run build
```

---

## Deployment Steps

1. **Database Migrations (Supabase):**
   Apply `supabase/migrations/0001_initial_schema.sql` via the Supabase CLI (`supabase db push`) or SQL Editor.
2. **Configure Production Worker Secret (Cloudflare):**
   ```bash
   npx wrangler secret put WORKER_SETTLEMENT_SECRET
   ```
3. **Build & Deploy to Cloudflare Workers:**
   ```bash
   npm run deploy
   ```
   This builds the client bundle and Worker bundle and deploys `sudoku-dominion` along with its `MatchRoomDO` and `MatchmakingDO` SQLite Durable Object migrations.
