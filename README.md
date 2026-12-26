# SUDOKU ARENA — Tactical Grid Warfare

**SUDOKU ARENA** is a tactile multiplayer and campaign Sudoku arcade web game built on **React 19 + Framer Motion + Cloudflare Durable Objects + Supabase**. It combines pure unique-solution Sudoku deduction with real-time shared-grid territory battles (*Arena Control* & *Speed Sprint*), a winding **100-level Biome Saga World Map**, **10 reactive Boss Encounters**, **8 holographic Tactical Glyph battle cards**, **5 Board Skins**, and a **dual-mode ElevenLabs MP3 + Web Audio harmonic sound engine**.

- **Live Game URL (Cloudflare Edge + Durable Objects):** `https://sudoku.wizbob20.workers.dev` *(legacy `sudoku-dominion.wizbob20.workers.dev` 301-redirects automatically)*
- **Full Game Design & Technical Architecture Spec:** [`docs/GAME_DESIGN.md`](./docs/GAME_DESIGN.md)

---

## Key Highlights

### 1. Tactile Video-Game UI (React 19 + Framer Motion + 21st.dev Primitives)
- **21st.dev-Inspired Arcade Primitives (`src/client/components/ui/ArcadePrimitives.tsx`):**
  - `SpotlightCard`: Cursor-tracking radial spotlight cards with glowing borders.
  - `ArcadeButton`: 3D beveled arcade buttons with tactile press depth and hover shimmer sweeps.
  - `HoloBattleCard`: Collectible holographic foil battle cards with energy crystal cost badges, slot tags, and live cooldown progress overlays.
  - `FloatingCombatOverlay`: Spring-animated floating score popups (`+200 NEXUS!`, `SECTOR CAPTURED!`, `OVERHEAT!`) and victory `canvas-confetti` bursts.
- **Candy-Crush-Style Winding Saga Map (`src/client/components/CampaignMapView.tsx`):** Serpentine biome path across 5 worlds (100 levels + 10 Boss nodes) with pulsing current-stage beacons, star crowns, and biome chapter switchers.

### 2. Sub-Millisecond / Zero-RTT Edge Multiplayer (`src/worker/`)
- **0 ms Instant Room Creation:** Private room codes generate locally in `0 ms` and auto-initialize on the edge inside `MatchRoomDO.fetch()` during the WebSocket `101 Switching Protocols` upgrade handshake (0 extra HTTP round trips).
- **Direct Edge-WebSocket Presence & Invites (`MatchmakingDO.ts`):** Every online player maintains an edge WebSocket (`/api/ws/queue`) with `lobby_track` and `lobby_notify_invite`, delivering live Contender presence and 1-click battle invites in ~13 ms one-way (`~27 ms` full RTT) without waiting on database polling.
- **0 ms Optimistic Move Prediction + 45-Byte Focus Frames:** Valid digit placements render on the local board in `0 ms` with floating score popups while `MatchRoomDO` authoritatively validates from in-memory state (`this.memState`), broadcasts `move_result`, and streams 45-byte `focus_update` frames whenever a rival shifts 3×3 sectors.
- **Multi-Tab & Multi-Device Safe (`sessionKey`):** Tab-scoped `sessionKey` (`sessionStorage`) paired with persistent `playerId` (`localStorage`) lets you test 1v1 multiplayer across two tabs in the same browser or across multiple devices seamlessly.

### 3. ElevenLabs Sound Effects Pipeline (`scripts/generate-elevenlabs-sfx.mjs` + `src/client/audio/soundEngine.ts`)
- Run `ELEVENLABS_API_KEY=... npm run generate:sfx` to generate 12 bespoke arcade MP3 sound effects (`select`, `place`, `note`, `error`, `line_clear`, `sector_capture`, `triad`, `card_cast`, `boss_attack`, `countdown`, `victory`, `defeat`) into `public/sfx/` via the ElevenLabs Sound Generation API (`https://api.elevenlabs.io/v1/sound-generation`).
- `SoundEngine` automatically preloads and plays `/sfx/<cue>.mp3` buffers with zero-latency Web Audio `AudioBufferSourceNode` playback and falls back seamlessly to procedural pentatonic Web Audio synthesis for any cue not yet generated.

---

## Repository Structure

```text
sudoku-dominion/
├── docs/
│   └── GAME_DESIGN.md                   # Complete Game Design Document & Architecture Plan
├── scripts/
│   └── generate-elevenlabs-sfx.mjs      # ElevenLabs Sound Effects MP3 generator (npm run generate:sfx)
├── supabase/
│   └── migrations/
│       └── 0001_initial_schema.sql      # Postgres tables, RLS policies, Realtime & Elo MMR RPCs
├── src/
│   ├── shared/                          # Isomorphic TypeScript logic shared by Browser & Worker
│   │   ├── types.ts                     # Domain models & low-latency WebSocket wire protocol
│   │   ├── sudokuEngine.ts              # Mulberry32 PRNG, unique-solution generator & logic tutor
│   │   ├── cards.ts                     # 8 Tactical Glyph cards & Ranked deck fairness validator
│   │   ├── campaignData.ts              # 100 sawtooth-paced levels across 5 biomes + 10 Bosses
│   │   ├── skins.ts                     # 5 Board Skins & harmonic timbre mappings
│   │   └── __tests__/engine.test.ts     # Vitest unit suite
│   ├── worker/                          # Cloudflare Worker & SQLite Durable Objects
│   │   ├── index.ts                     # API router, SPA asset handler & WebSocket gateway
│   │   ├── MatchRoomDO.ts               # Authoritative 0-RTT PvP & Bot-Sparring room DO
│   │   └── MatchmakingDO.ts             # Live lobby presence, direct invites & Casual/Ranked queue DO
│   └── client/                          # React 19 + Framer Motion + Lucide + Web Audio SPA
│       ├── main.tsx                     # LazyMotion root bootstrap
│       ├── App.tsx                      # Arcade HUD shell, routing, deep links & invite banner
│       ├── audio/soundEngine.ts         # Sample-preloading ElevenLabs + Web Audio synth engine
│       ├── services/
│       │   ├── supabaseClient.ts        # Profile sync, friends & Ranked leaderboards
│       │   └── multiplayerSocket.ts     # 0-RTT Hibernation-aware WebSocket room & lobby clients
│       ├── styles/index.css             # 5-biome arcade CSS token system & 3D bevel surfaces
│       └── components/
│           ├── ui/ArcadePrimitives.tsx  # SpotlightCard, ArcadeButton, HoloBattleCard, CombatOverlay
│           ├── HomeHub.tsx              # Battle-pass hero stage, quick-play cards & telemetry strip
│           ├── CampaignMapView.tsx      # Winding Candy-Crush-style 100-level Biome Saga Map
│           ├── ClassicView.tsx          # Classic 4-tier selector & Daily Seeded Trial arena
│           ├── SoloGameView.tsx         # Solo & Boss encounter arena HUD
│           ├── MultiplayerHub.tsx       # Instant room host, live Contenders radar & Ranked queue
│           ├── MultiplayerMatchView.tsx # Live 1v1 Tug-of-War HUD, 3x3 territory map & card bar
│           ├── DeckArmoryView.tsx       # Collectible holographic 3-card loadout builder & skins
│           ├── FriendsDrawer.tsx        # Online contenders, SD-XXXXXX friend codes & 1-click duels
│           ├── SudokuBoard.tsx          # High-contrast 9x9 tactical grid with rival focus reticles
│           ├── TacticalDeckBar.tsx      # In-match holographic card hand & energy crystal meter
│           └── TopNav.tsx               # Arcade header bar (Rank badge, Stars, Friends, Audio, Skins)
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── wrangler.jsonc
```

---

## Local Setup & Commands

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Generate bespoke ElevenLabs MP3 sound effects into public/sfx/
ELEVENLABS_API_KEY=your_key_here npm run generate:sfx

# 3. Run unit tests
npm test

# 4. Start local full-stack dev server (Vite + Cloudflare Worker + Durable Objects)
npm run dev

# 5. Build & deploy to Cloudflare Workers (sudoku)
npm run deploy
```

### Attaching a Custom Domain (e.g., `sudoku.dev`)
The Worker is deployed as **`sudoku`** at `https://sudoku.wizbob20.workers.dev`. Once you register or add a custom domain such as `sudoku.dev` to your Cloudflare account, open **Cloudflare Dashboard → Workers & Pages → `sudoku` → Settings → Domains & Routes → Add → Custom Domain** and enter `sudoku.dev` to bind SSL + WebSockets in one click.
