# Sudoku Dominion — Game Design & Technical Architecture Plan

> [!IMPORTANT]
> **Creative Vision:** *Sudoku Dominion* transforms Sudoku from a solitary pen-and-paper race against a stopwatch into a **tactical territory-control puzzle game** with a 100-level biome campaign, reactive boss battles, balanced Focus-powered tactical cards, and real-time competitive multiplayer powered by Cloudflare Durable Objects and Supabase.

---

## 1. Competitive Research & Mechanical Synthesis

### 1.1 Lessons from *Candy Crush Saga* (Progression, Pacing, & Variety)

Research into *Candy Crush Saga*'s level design systems (including King's level-design post-mortems on blocker readability and sawtooth pacing) highlights four principles that keep a single core grid engaging across hundreds of levels:

| *Candy Crush* Principle | Why It Works | Adaptation in *Sudoku Dominion* |
| :--- | :--- | :--- |
| **Sawtooth Difficulty Wave** | Linear difficulty causes burnout. *Candy Crush* alternates onboarding honeymoons, 3-level ramps, **Pinch Points**, and **Dopamine Chaser** breeze levels. | Every 10-level chapter follows a sculpted rhythm: showcase levels (`x1–x2`), escalation (`x3, x6–x7`), a high-cascade **Surge Breeze** (`x5`), a tight **Pinch Point** (`x4, x9`), and a **Chapter Boss** (`x0`). |
| **Varied Win Conditions** | Jelly, Ingredients, and Candy Orders ask players to prioritize *different regions or pieces* on the same 9×9/match-3 grid. | Beyond full-board **Classic Purge**, campaign levels rotate **Relic Harvest** (solve all crystalline Relic cells to win immediately), **Digit Hunt** (complete all 9 instances of target numbers like `3, 7, 9`), and **Tempo Blitz** (beat decaying combo clocks). |
| **Spatial Blockers** | Frosting and Licorice reshape *where* you can play first, forcing topological planning. | **Frost Cells** lock direct input until an orthogonal neighbor is solved (shattering the ice). **Umbral Fog Boxes** dim clues inside a 3×3 sector until 2 intersecting row/column cells illuminate it. |
| **Zero-RNG Readability** | King removed legacy RNG blockers (*Mystery/Chameleon Candy*) when telemetry showed opaque randomness eroded player trust. | **Strict Determinism Rule:** Every puzzle has a mathematically verified **unique logical solution**. Blockers restrict *order of access* or *perceptual aids*, never logical solvability. |

---

### 1.2 Lessons from *Word Domination* (Real-Time PvP & Tactical Boosters)

*Word Domination* (MAG Interactive) reinvented asynchronous Scrabble into 5-minute synchronous duels through live tile visibility, board multipliers, and booster cards—while player reviews also expose critical pitfalls to avoid:

| *Word Domination* Mechanic / Lesson | Player Reception | Adaptation & Improvement in *Sudoku Dominion* |
| :--- | :--- | :--- |
| **Live Opponent Presence** | High tension: watching an opponent eye a triple-word tile makes every second tactile. | Players see their rival's **live Sector Focus pulse** (which 3×3 box they are inspecting), current Combo Streak, and Focus Energy pips—while keeping **Pencil Marks strictly private**. |
| **High-Value Bonus Squares** | Creates spatial focal points on the grid so players contest specific territory. | **Nexus Cells (`2× Score` + `+2 Focus Energy`)** spawn symmetrically on empty cells, rewarding players who crack hard logical intersections early instead of farming easy edge singles. |
| **Tactical Booster Cards** | Makes matches dynamic and expressive; no two duels play out identically. | **3-Card Tactical Glyph Loadout** (Insight, Tempo, Control/Disruption) cast mid-match to amplify combos, shield territory, or disrupt opponent tempo. |
| **Pitfall Fixed: Pay-to-Win Card Escalation** | Top complaint in *Word Domination*: *"At higher levels it drops from a game of words to a game of magic and boosters."* | **Non-consumable cards fueled by solving skill.** Players start every match at `0 Focus Energy` and earn energy **only** via valid Sudoku deductions (`+1` per cell, `+2` per house/Nexus). In Ranked, all cards use flat tournament stats. |
| **Pitfall Fixed: Opaque Card Notifications** | Players wished for clearer text explaining what booster an opponent just played. | Every card cast triggers a **named HUD Telemetry Banner**, distinct audio sting, duration ring, and explicit counter-play hint. |

---

### 1.3 Original Multiplayer Innovation: *Dominion Control* (Shared Contested Grid)

Most multiplayer Sudoku apps simply give two players separate copies of a puzzle and declare the faster typist the winner—reducing the opponent to a glorified timer. *Sudoku Dominion* supports **Parallel Sprint** for purists, but introduces **Dominion Control** as its signature competitive format:

1. **One Shared 9×9 Battlefield:** Both players solve the **same live 9×9 grid** simultaneously. Whenever either player places a valid digit, that cell locks in with their **Crest Color** (Cyan vs. Crimson) and immediately acts as a **new revealed clue** for both players.
2. **The Deduction Dilemma ("Don't Feed the Finish"):** Placing the 7th digit in a 3×3 box exposes the remaining 2 cells as trivial naked singles. Skilled players use **private Pencil Marks** to quietly deduce 3–4 linked cells, then execute a rapid **Combo Sweep** so their opponent cannot snipe the final cell!
3. **3×3 Sector Majority & Triad Resonance:**
   - Each 3×3 box is a **Sector**. Claiming the majority of empty cells in a Sector (or placing the completing 9th cell to break an even split) captures that **Sector Banner (`+150 pts`)**.
   - Capturing 3 Sectors in a horizontal, vertical, or diagonal line triggers **Triad Resonance (`+250 pts`)**—layering macro area-control strategy directly atop pure Sudoku deduction.
4. **Anti-Guess Overheat Lockout:** Entering a wrong digit deducts `-50 pts`, resets your Combo Multiplier (`1.0×`), drains `1 Focus Energy`, and triggers a **3.5-second Overheat Lockout** (`+1.5s` per consecutive error). Logical certainty always beats 50/50 guessing.

---

## 2. Architecture Evaluation: All-Cloudflare vs. Split (Cloudflare + Supabase)

### 2.1 Tradeoff Evaluation

| Architectural Concern | Option A: 100% Cloudflare (Workers + DO + D1 + KV) | Option B: Split — Cloudflare (Workers + DO) + Supabase (Auth + Postgres + Realtime) | Verdict |
| :--- | :--- | :--- | :--- |
| **Authoritative Real-Time Match Loop (<20ms validation & hidden solution)** | **Excellent.** Durable Objects hold the hidden 9×9 solution in memory/SQLite, validate moves in <2ms, run DO Alarms for timers/lockouts, and push WebSocket deltas. | **Excellent.** Uses Cloudflare Durable Objects (`MatchRoomDO` & `MatchmakingDO`) for the exact same authoritative match engine. | **Tie** (Cloudflare DO wins over Supabase Realtime for authoritative game servers). |
| **Authentication & Instant Guest-to-Account Upgrade** | **Manual Effort.** Requires building custom OAuth/magic-link flows, session tables in D1, and token refresh logic. | **Turnkey.** Supabase Auth provides 1-click Anonymous Guest sessions (zero login wall) + seamless upgrade to Email/OAuth with signed JWTs verifiable at the Cloudflare edge. | **Option B (Split)** |
| **Friends Graph, Online Presence & Direct Invites** | **High Complexity.** Requires building a global presence mesh across Durable Objects to track who is online in menus vs. matches. | **Native.** Supabase Realtime Presence (`lobby:online`) + Postgres Changes on `match_invites` deliver instant *"Friends Online"* indicators and live challenge toasts. | **Option B (Split)** |
| **Campaign Progress, Profiles & Ranked Leaderboards** | D1 works well for SQLite reads, but lacks built-in Row-Level Security (RLS) for direct client queries. | **Native.** Supabase Postgres + RLS lets the web client safely query leaderboards, friend lists, and sync 100-level campaign stars directly, while Cloudflare settles authoritative match ratings. | **Option B (Split)** |
| **Operational Cost & Scaling** | Free tier eligible ($0/mo at launch). | Free tier on **both** Cloudflare Workers/DO (SQLite) and Supabase ($0/mo confirmed via account quote). | **Option B Recommended** |

### 2.2 Recommended Split Architecture & Service Responsibilities

```mermaid
flowchart LR
    subgraph Client["Browser Client (React + TypeScript + Vite + Web Audio)"]
        UI["Game Modes, 5 Biome Skins & Procedural Audio"]
        LocalEngine["Deterministic Seeded Sudoku Engine & Offline Cache"]
    end

    subgraph CF["Cloudflare Edge (sudoku-dominion.wizbob20.workers.dev)"]
        Worker["Cloudflare Worker (Static Assets + API Router + JWT Verifier)"]
        MMDO["MatchmakingDO (Casual & Ranked MMR Queues)"]
        RoomDO["MatchRoomDO (SQLite-backed Authoritative PvP Room, Hidden Solution, Cards & Alarms)"]
    end

    subgraph SB["Supabase (Standalone Project: sudoku-dominion)"]
        Auth["Supabase Auth (Anonymous Guest + Email/Account Upgrade)"]
        PG["Postgres + RLS (profiles, campaign_progress, friendships, match_invites, match_history)"]
        RT["Supabase Realtime (Global Online Presence & Instant Challenge Invites)"]
    end

    UI <-->|"HTTPS Static Assets + REST"| Worker
    UI <-->|"WebSocket (Moves, Cards, Sector Telemetry)"| RoomDO
    UI <-->|"WebSocket (Queue Pairing)"| MMDO
    Worker --> MMDO
    Worker --> RoomDO
    UI <-->|"Auth, RLS Queries, Presence & Invites"| Auth
    UI <-->|"Campaign Sync & Leaderboards"| PG
    UI <-->|"Live Friend Status & Challenge Toasts"| RT
    RoomDO -->|"Authoritative Match Settlement & Elo/MMR Update"| PG
```

1. **What Runs on Cloudflare:**
   - **Workers Static Assets:** Serves the compiled React/Vite web application globally with SPA routing.
   - **Workers API (`/api/*`):** Verifies Supabase user identity tokens, creates private rooms (`POST /api/rooms`), exposes health/config endpoints, and upgrades WebSocket connections (`/api/ws/match/:roomCode`, `/api/ws/queue`).
   - **`MatchmakingDO` (Durable Object):** Pairs players in Public Casual and Ranked queues (expanding MMR search windows over time, with an optional player-triggered Rival Bot match so solo testers never get stuck in an empty queue).
   - **`MatchRoomDO` (SQLite Durable Object):** One isolated instance per match room. Generates and stores the **secret 9×9 solution** server-side (never transmitted to browsers), validates every cell placement and Tactical Card play, enforces Overheat Lockouts and match timers via DO Alarms, and submits signed post-match Elo/rating settlements to Supabase.
2. **What Runs on Supabase:**
   - **Supabase Auth:** Automatic guest identity on first visit (allowing instant Campaign and PvP play with zero friction) plus full Email/Password sign-up/sign-in to lock in handles across devices.
   - **Supabase Postgres (`public` schema with RLS):**
     - `profiles`: Unique player handle, friend code, avatar crest, Ranked MMR (`rating`, `rd`, `rank_tier`), wins/losses, unlocked skins, and equipped 3-card deck.
     - `campaign_progress`: Per-level stars (`1–3`), best clear time, high score, and boss completion flags across Levels 1–100.
     - `friendships`: Bidirectional friend requests and accepted friends list.
     - `match_invites`: Live private-room challenge invitations between friends.
     - `match_history`: Authoritative multiplayer match records powering player history and the **Global Ranked Leaderboard**.
   - **Supabase Realtime:** `Presence` channel tracking online players (`In Lobby`, `In Campaign`, `In Queue`, `In Duel`) and real-time subscription on `match_invites` for one-click **"Accept Challenge → Join Room"** flows.

---

## 3. Core Gameplay Loop & Game Modes

### 3.1 Micro, Meso, and Macro Loops

```mermaid
flowchart TD
    Micro["Micro Loop (Every 3–8s): Scan Grid -> Toggle Private Pencil Notes -> Deduce Cell -> Build Combo & Focus Energy -> Trigger Card or Sector Sweep"]
    Meso["Meso Loop (3–7m Match/Stage): Capture 3x3 Sectors / Clear Relics / Defeat Boss / Outscore Rival -> Earn Stars, XP, or Ranked MMR"]
    Macro["Macro Loop (Session-to-Session): Progress 100-Level Biome Map -> Unlock 5 Board Skins & 8 Tactical Cards -> Climb Bronze-to-Grandmaster Ranked Ladder"]
    Micro --> Meso --> Macro --> Micro
```

### 3.2 Complete Mode Specifications

#### 1. Classic Sudoku (Pure Solo Mastery)
- **Difficulties:**
  - **Easy** (38–42 givens; Naked & Hidden Singles; generous 5-mistake shield)
  - **Medium** (32–35 givens; Pointing Pairs & Box-Line interactions; 3 mistakes)
  - **Hard** (27–30 givens; Naked/Hidden Pairs & multi-house chaining; 3 mistakes)
  - **Very Hard** (23–26 givens; deep intersection chains & X-Wing patterns; 3 mistakes)
- **Quality-of-Life Craft:** Full keyboard (`1–9`, Arrows/`WASD`, `N` for Pencil Note mode, `Backspace` erase, `Z` undo) and touch/mouse numpad support, smart digit counter badges (dimming digits once all 9 are placed), optional conflict/same-digit highlight toggles, and Daily Seeded Challenge option.

#### 2. Campaign Mode (100 Numbered Levels Across 5 Biomes)
- **Data-Driven Extensibility:** Levels are defined via a deterministic descriptor schema (`levelNumber`, `biomeId`, `seed`, `difficulty`, `objectiveType`, `blockers`, `starTimeThresholds`, `bossId`). Adding Levels 101–200 requires zero engine rewrites—only appending chapter descriptors.
- **5 Chapters × 20 Levels Each:**

| Levels | Biome & Visual Skin | New Mechanics Introduced | Chapter Bosses |
| :--- | :--- | :--- | :--- |
| **1–20** | **Ch. 1: Sunlit Sanctum** *(Ivory Limestone & Brass)* | Core flow, Combo Surge, **Relic Harvest** (Lv 4), **Nexus Cells** (Lv 7) | **Lv 10:** *Archivist Solon*<br>**Lv 20:** *Aurelia the Gilded* |
| **21–40** | **Ch. 2: Glacial Observatory** *(Arctic Glass & Aurora Cyan)* | **Frost Cells** (shatter via orthogonal solve, Lv 21), **Digit Hunt** orders (Lv 26) | **Lv 30:** *Boreas Zero*<br>**Lv 40:** *Astraea Prism* |
| **41–60** | **Ch. 3: Kyoto Clockwork** *(Washi Paper, Cedar & Vermilion)* | **Tempo Blitz** decaying clock (Lv 42), dual Frost + Relic puzzles (Lv 47) | **Lv 50:** *Chronos Gearwright*<br>**Lv 60:** *Sylva Thorn* |
| **61–80** | **Ch. 4: Obsidian Forge** *(Volcanic Carbon & Ember Neon)* | **Volatile Ember Cells** (high-value timed targets, Lv 62), Hard-grade logic | **Lv 70:** *Vulcan Ignis*<br>**Lv 80:** *Ferrum Rex* |
| **81–100** | **Ch. 5: Astral Singularity** *(Cosmic Indigo & Starlight Gold)* | **Umbral Fog Sectors** (illuminate via cross-box solves, Lv 81), Very Hard synthesis | **Lv 90:** *Nyx Veilwalker*<br>**Lv 100:** *The Architect Prime* |

#### 3. Boss Encounters (Every 10th Level)
Each boss transforms the 9×9 grid into an active tactical duel with a **Boss Integrity (HP) Bar**, **Cast Telegraph Timer**, and distinct counter-play:
- **Damage & Stun Loop:** Every valid placement damages Boss Integrity (`Base × Combo Multiplier`). Completing any Row, Column, or 3×3 Sector unleashes a **Sector Breaker Strike (`3.5× damage`)**. When a Boss telegraphs a **Ritual Cell** on the board (12–18s radial ring), deducing and solving that cell before the ring closes **interrupts the Boss's ability and stuns them for 8 seconds** (`1.5× bonus damage window`).
- **Representative Boss Archetypes:**
  - *Archivist Solon (Lv 10):* Periodically encases 2 cells in Sandstone Frost; teaches orthogonal breach routing.
  - *Boreas Zero (Lv 30):* Freezes an entire 3×3 Sector until an aligned row/column cell outside the box is solved.
  - *Chronos Gearwright (Lv 50):* Advances a Doomsday Pendulum every 15s; completing any house rewinds his clock.
  - *Ferrum Rex (Lv 80):* Plated Armor absorbs 50% of single-cell hits; players must build Pencil Notes and unleash `≥3×` Combo Chains or Sector Breakers to pierce armor.
  - *The Architect Prime (Lv 100):* Two-phase finale combining Nexus contention, Umbral Fog Sectors, and dual Ritual telegraphs.

#### 4. Multiplayer Suite: Casual Rooms, Public Matchmaking & Ranked Ladder

```mermaid
sequenceDiagram
    participant P1 as Player A
    participant SB as Supabase (Presence/Invites)
    participant MM as MatchmakingDO (Cloudflare)
    participant Room as MatchRoomDO (Cloudflare)
    participant P2 as Player B

    alt Casual Private Room / Friend Challenge
        P1->>Room: POST /api/rooms (Create 6-char Room Code)
        P1->>SB: Insert match_invite (to Player B)
        SB-->>P2: Realtime Invite Toast ("Challenge from Player A!")
        P2->>Room: Connect WebSocket /api/ws/match/:code
    else Public Casual or Ranked Queue
        P1->>MM: WS Join Queue (mode, MMR, deck)
        P2->>MM: WS Join Queue (mode, MMR, deck)
        MM->>Room: Provision Authoritative Room + Seeded Puzzle
        MM-->>P1: match_found (roomCode)
        MM-->>P2: match_found (roomCode)
    end
    Room-->>P1: 3-2-1 Sync Countdown + Givens + Nexus Map
    Room-->>P2: 3-2-1 Sync Countdown + Givens + Nexus Map
    loop Real-Time Duel
        P1->>Room: place_digit(cell, digit) / cast_card(cardId, target)
        Room->>Room: Validate vs Hidden Solution, Update Sectors & Energy
        Room-->>P1: state_delta + score + telemetry
        Room-->>P2: state_delta + opponent focus/card telemetry
    end
    Room->>SB: Settle Match History & Ranked Elo/MMR Delta
    Room-->>P1: Match Summary, Sector Breakdown & Rating Change
    Room-->>P2: Match Summary, Sector Breakdown & Rating Change
```

- **Casual Private Rooms & Friends:**
  - Create a 6-character shareable Room Code (e.g., `K9X-4P2`), choose **Dominion Control** or **Parallel Sprint**, choose Difficulty, and toggle Cards On/Off.
  - **Friends Drawer:** Add friends by Handle or Friend Code, view real-time online status via Supabase Presence, and click **Challenge** to push a live invite banner directly onto their screen.
- **Public Matchmaking (Casual):**
  - One-click global queue with relaxed skill pairing, no MMR stake, full card experimentation, and an optional **"Spar Rival Bot Now"** button if the player prefers zero wait during off-peak hours.
- **Ranked Multiplayer (Competitive Ruleset):**
  - **What Makes Ranked Different from Casual:**
    1. **Standardized Tournament Format:** Strictly **Dominion Control**, fixed **Medium-Hard Competitive Grade** seeds (28–32 givens, verified logical depth), strict **6-minute match clock**, and **Tournament Deck Rule** (every card unlocked at flat stats; max 1 Disruption card per 3-card loadout—zero pay-to-win or progression imbalance).
    2. **Strict Overheat Escalation:** Mistakes cost `-60 pts` and escalate lockout (`3.5s → 5.0s → 6.5s`), heavily rewarding clean deduction under pressure.
    3. **Elo / Glicko-Style Rating & Tier Ladder:**
       - Players start at **1200 MMR** with dynamic K-factor (`K = 36` during first 10 placement games, `K = 24` standard, `K = 16` above 2000 MMR) plus a small **Dominion Margin Bonus** (`±1 to ±4 MMR` for decisive 6+ Sector sweeps, capped to prevent farming).
       - **6 Competitive Tiers:** `Bronze (<1150)` → `Silver (1150–1349)` → `Gold (1350–1549)` → `Platinum (1550–1749)` → `Diamond (1750–1999)` → `Grandmaster (2000+)`.

---

## 4. Tactical Cards & Modifiers Specification

All cards cost **Focus Energy** (max cap `10`, starting at `0`; `+1` per valid cell, `+2` per Nexus cell or Row/Col/Sector completion) and share a `3s` global cooldown plus per-card cooldowns:

| Card Name | Slot Archetype | Cost / Cooldown | Effect | Counter-Play & Fairness Guarantee |
| :--- | :--- | :--- | :--- | :--- |
| **Sovereign Surge** | Tempo | `4⚡` / `20s` | Your next 3 valid placements within 12s earn `2×` points. | Telegraphed glow lets rival contest your active Sector or cast *Siphon Pulse*. |
| **Overclock** | Tempo | `4⚡` / `22s` | Freezes Combo Timer decay for 14s and boosts Sector Capture bonus by `+25%`. | Rewards pre-planned box completions; zero effect without valid solves. |
| **Logic Lens** | Insight | `4⚡` / `20s` | Pulses the empty cell with the fewest legal candidates (guaranteed single) and fills private candidate notes in its Sector. | Never auto-types the answer; player must still deduce and input the digit. |
| **Aegis Ward** | Defense | `3⚡` / `18s` | Shields you for 12s—instantly cleanses active disruptions and blocks incoming disruption cards. | Low `3⚡` cost ensures alert players can always hold energy to counter disruptions. |
| **Cryo Lock** | Control | `5⚡` / `24s` | Freezes up to 2 unclaimed cells in a target Sector for 9s against opponent input. | Solving an orthogonal neighbor shatters *Cryo Lock* early; prevents cheap box-sniping. |
| **Siphon Pulse** | Tactical | `5⚡` / `24s` | For 10s, opponent solves inside any Sector where you own ≥1 cell grant you `35%` points and `+1⚡`. | Rival sees the Siphon aura and can pivot to an uncontested Sector for 10s. |
| **Ink Shroud** | Disruption | `5⚡` / `25s` | Veils dynamic digit highlights and dims clues inside rival's focused Sector for 10s. | Rival can cleanse with *Aegis Ward*, pivot to any of the other 8 Sectors, or cross-hatch from outside rows/columns. |
| **Candidate Static** | Disruption | `4⚡` / `22s` | Temporarily hides rival's pencil-mark overlay for 8s (notes return intact afterward). | Never erases player work; rewards working memory and mental scanning. |

---

## 5. Visual Direction, Accessibility & Audio Architecture

1. **Five Distinct Board Skins (WCAG AAA Digit Clarity):**
   - *Obsidian Cyber-Grid* (Default Competitive Dark — Carbon slate, cyan/crimson territory crests, glassmorphic telemetry)
   - *Sunlit Sanctum* (Daylight High-Clarity — Warm ivory limestone, brushed brass 3×3 dividers, cobalt & terracotta ink)
   - *Glacial Observatory* (Deep arctic navy, aurora teal accents, frosted crystal cells)
   - *Kyoto Washi & Sumi* (Textured warm washi paper, cedar joinery borders, sumi-ink numerals & vermilion stamps)
   - *Astral Singularity* (Cosmic indigo velvet, gilded filigree, starlight numerals)
2. **Grid Readability Invariants:**
   - Tabular numerals (`font-variant-numeric: tabular-nums`), heavy distinct weight for Given Clues vs. Player Crest Digits, `3px` high-contrast 3×3 Sector borders vs. `1px` cell hairlines, and **positional 3×3 sub-grid Pencil Marks** (`1` always top-left, `5` center, `9` bottom-right).
3. **Purposeful Procedural Audio (`Web Audio API`):**
   - Zero-latency synthesized marimba/bell/FM voices scaled to a **C-major pentatonic combo ladder** (`C5 → D5 → E5 → G5 → A5 → C6`), subtle graphite ticks for pencil notes, crystalline high-pass bursts for Frost shatters, triumphant major-7th arpeggios for Sector Captures, and distinct directional stings for Card casts and Boss telegraphs.

---

## 6. Release Roadmap: First Playable Release vs. Post-Launch Phases

| Scope | Included in First Playable Release (v1.0 — Built & Deployed Today) | Phase 2 & Phase 3 Post-Launch Roadmap |
| :--- | :--- | :--- |
| **Core & Solo** | Deterministic unique-solution Sudoku generator/grader, full keyboard + touch controls, Positional Notes, Undo, Hints, **Classic Mode** (4 difficulties). | Puzzle Replay scrubber, post-game logical step tutor ("Missed X-Wing at 02:14"), custom puzzle string importer. |
| **Campaign & Bosses** | **All 100 numbered levels** across 5 biomes with sawtooth pacing, Relic/Digit-Hunt/Tempo objectives, Frost & Fog blockers, and **all 10 playable Boss Encounters**. | Procedural Endless Ascent tower (Lv 101+), weekly curated Season Chapters, Community Level Creator. |
| **Multiplayer** | **Cloudflare Durable Objects** live WebSocket rooms (`Dominion Control` + `Parallel Sprint`), Private Room Codes, Public Casual & Ranked Matchmaking, Rival Bot sparring fallback, **8 Tactical Cards** + 3-card Deck Builder. | 2v2 Co-op Relay Dominion, 8-player Swiss Bracket Tournaments, Live Spectator mode with win-probability graph. |
| **Social & Meta** | **Supabase** Guest + Email Auth, Player Handles & Friend Codes, Online Friend Presence, Live Challenge Invites, Cloud Campaign Sync, Ranked Elo/MMR Ladder & Global Leaderboard. | Seasonal Battle Pass cosmetics, Guilds/Clans territory wars, Native iOS/Android Capacitor wrapper + push notifications. |
| **Visuals & Audio** | **All 5 Biome Board Skins** switchable live + auto-matched to Campaign chapters, Web Audio procedural sound engine, purposeful micro-animations. | ElevenLabs bespoke voiced Boss taunts & announcer packs, custom haptics on mobile PWA. |
