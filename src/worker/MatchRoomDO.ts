import { DurableObject } from 'cloudflare:workers';
import {
  checkHouseCompletions,
  findBestLogicalCell,
  generatePuzzle,
  getOrthogonalNeighbors,
  getSector,
  getSectorCells,
  SECTOR_TRIADS,
} from '../shared/sudokuEngine';
import { TACTICAL_CARDS, validateDeck } from '../shared/cards';
import type {
  ActiveCardEffect,
  CardId,
  ClientToRoomMessage,
  CrestColor,
  Difficulty,
  MultiplayerRulesMode,
  PlayerMatchState,
  PublicRoomSnapshot,
  QueueType,
  RoomToClientMessage,
  TelemetryEvent,
} from '../shared/types';

interface InternalRoomState extends PublicRoomSnapshot {
  seed: string;
  solution: number[]; // Strictly server-only! Never sent to clients.
  settled: boolean;
  roundNumber: number;
}

interface WsAttachment {
  sessionId: string;
  playerId: string | null;
  sessionKey: string | null;
  slot: 'A' | 'B' | 'spectator';
}

const MATCH_DURATION_MS = 6 * 60 * 1000;
const COUNTDOWN_MS = 2600; // Snappy 3-2-1 arcade countdown

const VALID_DIFFS = new Set<Difficulty>(['easy', 'medium', 'hard', 'very_hard']);
const VALID_QUEUES = new Set<QueueType>(['casual', 'ranked', 'private']);
const VALID_MODES = new Set<MultiplayerRulesMode>(['dominion', 'sprint']);

export class MatchRoomDO extends DurableObject<Env> {
  private memState: InternalRoomState | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_store (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          payload TEXT NOT NULL
        )
      `);
    });
  }

  private loadState(): InternalRoomState | null {
    if (this.memState) return this.memState;
    const rows = this.ctx.storage.sql
      .exec<{ payload: string }>('SELECT payload FROM room_store WHERE id = 1')
      .toArray();
    if (rows.length === 0) return null;
    this.memState = JSON.parse(rows[0].payload) as InternalRoomState;
    if (!this.memState.roundNumber) this.memState.roundNumber = 1;
    return this.memState;
  }

  private saveState(state: InternalRoomState): void {
    this.memState = state;
    this.ctx.storage.sql.exec(
      'INSERT INTO room_store (id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload',
      JSON.stringify(state)
    );
  }

  private stripSprintIfDominion(p: PlayerMatchState | null, mode: MultiplayerRulesMode): PlayerMatchState | null {
    if (!p) return null;
    if (mode === 'sprint') return p;
    const { sprintBoard: _sb, ...rest } = p;
    return rest;
  }

  private toPublicSnapshot(state: InternalRoomState): PublicRoomSnapshot {
    const now = Date.now();
    const activeEffects = state.activeEffects.filter((e) => e.expiresAt > now);
    const { solution: _hidden, seed: _seed, settled: _settled, players, ...pub } = state;
    return {
      ...pub,
      players: {
        A: this.stripSprintIfDominion(players.A, state.rulesMode),
        B: this.stripSprintIfDominion(players.B, state.rulesMode),
      },
      activeEffects,
      serverNow: now,
    };
  }

  private ensureRoomState(params: {
    roomCode: string;
    queueType: QueueType;
    rulesMode: MultiplayerRulesMode;
    difficulty: Difficulty;
    cardsEnabled: boolean;
  }): InternalRoomState {
    const existing = this.loadState();
    if (existing) return existing;

    const seed = `${params.roomCode}-${crypto.randomUUID()}`;
    const effectiveDifficulty: Difficulty =
      params.queueType === 'ranked' ? 'hard' : params.difficulty;
    const effectiveMode: MultiplayerRulesMode =
      params.queueType === 'ranked' ? 'dominion' : params.rulesMode;

    const puzzle = generatePuzzle(seed, effectiveDifficulty, { nexusCount: 6 });

    const initial: InternalRoomState = {
      roomCode: params.roomCode,
      roundNumber: 1,
      queueType: params.queueType,
      rulesMode: effectiveMode,
      difficulty: effectiveDifficulty,
      cardsEnabled: params.queueType === 'ranked' ? true : params.cardsEnabled,
      status: 'waiting',
      countdownEndsAt: null,
      startedAt: null,
      endsAt: null,
      serverNow: Date.now(),
      seed,
      givens: puzzle.givens,
      solution: puzzle.solution,
      board: [...puzzle.givens],
      cellOwners: puzzle.givens.map((v) => (v !== 0 ? 'given' : null)),
      nexusCells: puzzle.nexusCells,
      sectorOwners: new Array(9).fill(null),
      triadsClaimed: [],
      activeEffects: [],
      telemetryFeed: [
        {
          id: crypto.randomUUID(),
          timestamp: Date.now(),
          kind: 'system',
          headline: `Arena ${params.roomCode} ready (${effectiveMode.toUpperCase()} • ${effectiveDifficulty.replace('_', ' ').toUpperCase()})`,
        },
      ],
      players: { A: null, B: null },
      winnerSlot: null,
      settled: false,
    };

    this.saveState(initial);
    return initial;
  }

  async initRoom(params: {
    roomCode: string;
    queueType: QueueType;
    rulesMode: MultiplayerRulesMode;
    difficulty: Difficulty;
    cardsEnabled: boolean;
  }): Promise<PublicRoomSnapshot> {
    const state = this.ensureRoomState(params);
    return this.toPublicSnapshot(state);
  }

  async getSnapshot(): Promise<PublicRoomSnapshot | null> {
    const state = this.loadState();
    return state ? this.toPublicSnapshot(state) : null;
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const matchPath = url.pathname.match(/\/api\/ws\/match\/([A-Za-z0-9_-]{3,16})$/);
    const roomCode = (matchPath?.[1] ?? 'ARENA1').toUpperCase();

    if (request.headers.get('Upgrade') !== 'websocket') {
      const snap = await this.getSnapshot();
      if (!snap) return Response.json({ error: 'Room not found' }, { status: 404 });
      return Response.json(snap);
    }

    const qParam = (url.searchParams.get('queue') ?? 'private') as QueueType;
    const mParam = (url.searchParams.get('mode') ?? 'dominion') as MultiplayerRulesMode;
    const dParam = (url.searchParams.get('diff') ?? 'medium') as Difficulty;
    const cParam = url.searchParams.get('cards') !== '0';

    const state = this.ensureRoomState({
      roomCode,
      queueType: VALID_QUEUES.has(qParam) ? qParam : 'private',
      rulesMode: VALID_MODES.has(mParam) ? mParam : 'dominion',
      difficulty: VALID_DIFFS.has(dParam) ? dParam : 'medium',
      cardsEnabled: cParam,
    });

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    const attachment: WsAttachment = {
      sessionId: crypto.randomUUID(),
      playerId: null,
      sessionKey: null,
      slot: 'spectator',
    };

    // Zero-RTT Fast Join directly from WebSocket query parameters!
    const pid = url.searchParams.get('pid');
    const handle = url.searchParams.get('handle');
    if (pid && handle) {
      const skey = url.searchParams.get('skey') ?? pid;
      const crest = (url.searchParams.get('crest') ?? 'cyan') as CrestColor;
      const mmr = Number(url.searchParams.get('mmr') ?? '1200') || 1200;
      const tier = url.searchParams.get('tier') ?? 'Silver';
      const deckRaw = (url.searchParams.get('deck') ?? '')
        .split(',')
        .filter(Boolean) as CardId[];
      const spawnBot = url.searchParams.get('bot') === '1';

      await this.handleJoin(server, attachment, state, {
        type: 'join',
        playerId: pid,
        sessionKey: skey,
        handle,
        crest,
        mmr,
        rankTier: tier,
        equippedCards: deckRaw,
      });

      if (spawnBot && state.status === 'waiting' && !state.players.B) {
        await this.handleAddBot(state);
      }
    } else {
      server.serializeAttachment(attachment);
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string') return;
    let msg: ClientToRoomMessage;
    try {
      msg = JSON.parse(raw) as ClientToRoomMessage;
    } catch {
      return;
    }

    const state = this.loadState();
    if (!state) {
      this.sendTo(ws, { type: 'error', message: 'Room expired or missing.' });
      return;
    }

    const attachment = (ws.deserializeAttachment() as WsAttachment | null) ?? {
      sessionId: crypto.randomUUID(),
      playerId: null,
      sessionKey: null,
      slot: 'spectator',
    };

    switch (msg.type) {
      case 'join': {
        await this.handleJoin(ws, attachment, state, msg);
        break;
      }
      case 'add_bot': {
        await this.handleAddBot(state);
        break;
      }
      case 'focus_sector': {
        if (attachment.slot === 'A' || attachment.slot === 'B') {
          const p = state.players[attachment.slot];
          if (p && p.focusedSector !== msg.sector) {
            p.focusedSector = msg.sector;
            // Lightweight 46-byte delta frame (no SQLite write, no 5KB snapshot spam!)
            this.broadcastExcept(ws, {
              type: 'focus_update',
              slot: attachment.slot,
              sector: msg.sector,
            });
          }
        }
        break;
      }
      case 'place_digit': {
        if (attachment.slot === 'A' || attachment.slot === 'B') {
          await this.handlePlaceDigit(state, attachment.slot, msg.cellIndex, msg.digit, msg.seq);
        }
        break;
      }
      case 'cast_card': {
        if (attachment.slot === 'A' || attachment.slot === 'B') {
          await this.handleCastCard(state, attachment.slot, msg.cardId, msg.targetSector);
        }
        break;
      }
      case 'emote': {
        if (attachment.slot === 'A' || attachment.slot === 'B') {
          const p = state.players[attachment.slot];
          if (p) {
            this.broadcast({
              type: 'emote',
              slot: attachment.slot,
              handle: p.handle,
              text: msg.text.slice(0, 32),
            });
          }
        }
        break;
      }
      case 'forfeit': {
        if (state.status === 'active' && (attachment.slot === 'A' || attachment.slot === 'B')) {
          const winner: 'A' | 'B' = attachment.slot === 'A' ? 'B' : 'A';
          const quitter = state.players[attachment.slot]?.handle ?? 'Opponent';
          await this.finishMatch(state, `${quitter} forfeited the match`, winner);
        }
        break;
      }
      case 'rematch': {
        if (state.status === 'finished' && (attachment.slot === 'A' || attachment.slot === 'B')) {
          await this.handleRematch(state);
        }
        break;
      }
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    const state = this.loadState();
    if (!state) return;
    const att = ws.deserializeAttachment() as WsAttachment | null;
    if (!att || (att.slot !== 'A' && att.slot !== 'B')) return;

    const stillConnected = this.ctx.getWebSockets().some((other) => {
      if (other === ws) return false;
      const oAtt = other.deserializeAttachment() as WsAttachment | null;
      return oAtt?.slot === att.slot;
    });

    const player = state.players[att.slot];
    if (player && !stillConnected) {
      player.connected = false;
      this.saveState(state);
      this.broadcastSnapshot(state);
    }
  }

  private hasActiveSocketForSlot(slot: 'A' | 'B', excludeWs: WebSocket): boolean {
    return this.ctx.getWebSockets().some((other) => {
      if (other === excludeWs) return false;
      const att = other.deserializeAttachment() as WsAttachment | null;
      return att?.slot === slot;
    });
  }

  private async handleJoin(
    ws: WebSocket,
    attachment: WsAttachment,
    state: InternalRoomState,
    msg: Extract<ClientToRoomMessage, { type: 'join' }>
  ): Promise<void> {
    const isRanked = state.queueType === 'ranked';
    const deck = validateDeck(msg.equippedCards, isRanked);
    const incomingKey = msg.sessionKey ?? msg.playerId;

    // Already joined on this exact socket via fast-join URL params
    if (
      (attachment.slot === 'A' || attachment.slot === 'B') &&
      attachment.sessionKey === incomingKey
    ) {
      this.sendTo(ws, {
        type: 'snapshot',
        snapshot: this.toPublicSnapshot(state),
        assignedSlot: attachment.slot,
      });
      return;
    }

    let assignedSlot: 'A' | 'B' | 'spectator' = 'spectator';

    const matchAKey =
      state.players.A &&
      (state.players.A.sessionKey === incomingKey ||
        (state.players.A.playerId === msg.playerId && !this.hasActiveSocketForSlot('A', ws)));
    const matchBKey =
      state.players.B &&
      (state.players.B.sessionKey === incomingKey ||
        (state.players.B.playerId === msg.playerId && !this.hasActiveSocketForSlot('B', ws)));

    if (matchAKey && state.players.A) {
      assignedSlot = 'A';
      state.players.A.connected = true;
      state.players.A.sessionKey = incomingKey;
      state.players.A.handle = msg.handle;
    } else if (matchBKey && state.players.B) {
      assignedSlot = 'B';
      state.players.B.connected = true;
      state.players.B.sessionKey = incomingKey;
      state.players.B.handle = msg.handle;
    } else if (!state.players.A) {
      assignedSlot = 'A';
      state.players.A = this.createPlayerState(
        'A',
        msg.playerId,
        incomingKey,
        msg.handle,
        'cyan',
        msg.mmr,
        msg.rankTier,
        deck,
        false,
        state.givens
      );
    } else if (!state.players.B) {
      assignedSlot = 'B';
      const secondCrest: CrestColor = state.players.A.crest === 'crimson' ? 'cyan' : 'crimson';
      // If testing in 2 tabs of the same browser, distinguish handle cleanly!
      const secondHandle =
        state.players.A.handle === msg.handle ? `${msg.handle} (P2)` : msg.handle;
      state.players.B = this.createPlayerState(
        'B',
        msg.playerId,
        incomingKey,
        secondHandle,
        secondCrest,
        msg.mmr,
        msg.rankTier,
        deck,
        false,
        state.givens
      );
    }

    attachment.playerId = msg.playerId;
    attachment.sessionKey = incomingKey;
    attachment.slot = assignedSlot;
    ws.serializeAttachment(attachment);

    if (state.status === 'waiting' && state.players.A && state.players.B) {
      await this.startCountdown(state);
    } else {
      this.saveState(state);
    }

    this.broadcastSnapshot(state);
  }

  private createPlayerState(
    slot: 'A' | 'B',
    playerId: string,
    sessionKey: string,
    handle: string,
    crest: CrestColor,
    mmr: number,
    rankTier: string,
    deck: CardId[],
    isBot: boolean,
    givens: number[]
  ): PlayerMatchState {
    return {
      slot,
      playerId,
      sessionKey,
      handle,
      crest,
      mmr: mmr || 1200,
      rankTier: rankTier || 'Silver',
      isBot,
      connected: true,
      score: 0,
      cellsSolved: 0,
      mistakes: 0,
      combo: 0,
      comboExpiresAt: 0,
      energy: 0,
      focusedSector: 4,
      lockoutUntil: 0,
      equippedCards: deck,
      cardCooldowns: {},
      lastCardCastAt: 0,
      sprintBoard: [...givens],
    };
  }

  private async handleAddBot(state: InternalRoomState): Promise<void> {
    if (state.status !== 'waiting' || state.players.B) return;
    const botNames = ['Cipher-IX', 'Kuro-Mecha', 'Valkyrie-AI', 'Solon-Prime'];
    const idx = crypto.getRandomValues(new Uint32Array(1))[0] % botNames.length;
    const baseMmr = state.players.A?.mmr ?? 1200;
    const botId = `bot-${crypto.randomUUID()}`;

    state.players.B = this.createPlayerState(
      'B',
      botId,
      botId,
      `${botNames[idx]} [BOT]`,
      'crimson',
      baseMmr,
      state.players.A?.rankTier ?? 'Silver',
      ['sovereign_surge', 'cryo_lock', 'aegis_ward'],
      true,
      state.givens
    );

    this.pushTelemetry(state, {
      kind: 'system',
      headline: `${state.players.B.handle} locked in!`,
    });

    await this.startCountdown(state);
    this.broadcastSnapshot(state);
  }

  private async startCountdown(state: InternalRoomState): Promise<void> {
    const now = Date.now();
    state.status = 'countdown';
    state.countdownEndsAt = now + COUNTDOWN_MS;
    this.saveState(state);
    await this.ctx.storage.setAlarm(state.countdownEndsAt);
  }

  override async alarm(): Promise<void> {
    const state = this.loadState();
    if (!state) return;
    const now = Date.now();

    state.activeEffects = state.activeEffects.filter((e) => e.expiresAt > now);

    if (state.status === 'countdown' && state.countdownEndsAt && now >= state.countdownEndsAt - 50) {
      state.status = 'active';
      state.startedAt = now;
      state.endsAt = now + MATCH_DURATION_MS;
      this.pushTelemetry(state, {
        kind: 'system',
        headline: 'FIGHT! Claim 3x3 Sectors & chain Nexus combos!',
      });
      this.saveState(state);
      this.broadcastSnapshot(state);
      await this.scheduleNextAlarm(state);
      return;
    }

    if (state.status === 'active') {
      if (state.endsAt && now >= state.endsAt) {
        await this.finishMatch(state, 'Time limit reached');
        return;
      }

      if (state.players.B?.isBot) {
        await this.performBotTick(state);
      }

      if ((state.status as string) === 'active') {
        this.saveState(state);
        await this.scheduleNextAlarm(state);
      }
    }
  }

  private async scheduleNextAlarm(state: InternalRoomState): Promise<void> {
    if (state.status !== 'active' || !state.endsAt) return;
    const now = Date.now();
    if (state.players.B?.isBot) {
      const botInterval =
        state.difficulty === 'easy'
          ? 5400
          : state.difficulty === 'medium'
          ? 4400
          : state.difficulty === 'hard'
          ? 3700
          : 3200;
      const jitter = (crypto.getRandomValues(new Uint32Array(1))[0] % 1300) - 450;
      const nextTick = Math.min(state.endsAt, now + botInterval + jitter);
      await this.ctx.storage.setAlarm(nextTick);
    } else {
      await this.ctx.storage.setAlarm(state.endsAt);
    }
  }

  private async performBotTick(state: InternalRoomState): Promise<void> {
    const bot = state.players.B;
    if (!bot || !bot.isBot || state.status !== 'active') return;
    const now = Date.now();
    if (bot.lockoutUntil > now) return;

    const frozenByA = new Set<number>();
    for (const eff of state.activeEffects) {
      if (eff.cardId === 'cryo_lock' && eff.casterSlot === 'A' && eff.expiresAt > now) {
        eff.lockedCells?.forEach((c) => frozenByA.add(c));
      }
    }

    const targetBoard = state.rulesMode === 'sprint' ? bot.sprintBoard! : state.board;
    const hint = findBestLogicalCell(targetBoard, frozenByA);
    if (!hint) return;

    const sector = getSector(hint.cellIndex);
    bot.focusedSector = sector;

    if (state.cardsEnabled && bot.energy >= 5 && now - bot.lastCardCastAt > 9000) {
      if ((bot.cardCooldowns.sovereign_surge ?? 0) <= now) {
        await this.handleCastCard(state, 'B', 'sovereign_surge');
      } else if ((bot.cardCooldowns.cryo_lock ?? 0) <= now) {
        await this.handleCastCard(state, 'B', 'cryo_lock', sector);
      }
    }

    const correctDigit = state.solution[hint.cellIndex];
    await this.handlePlaceDigit(state, 'B', hint.cellIndex, correctDigit);
  }

  private async handlePlaceDigit(
    state: InternalRoomState,
    slot: 'A' | 'B',
    cellIndex: number,
    digit: number,
    seq?: number
  ): Promise<void> {
    if (state.status !== 'active') return;
    if (cellIndex < 0 || cellIndex >= 81 || digit < 1 || digit > 9) return;

    const now = Date.now();
    state.activeEffects = state.activeEffects.filter((e) => e.expiresAt > now);

    const player = state.players[slot];
    const opponentSlot: 'A' | 'B' = slot === 'A' ? 'B' : 'A';
    const opponent = state.players[opponentSlot];
    if (!player) return;

    if (player.lockoutUntil > now) return;

    const activeBoard = state.rulesMode === 'sprint' ? player.sprintBoard! : state.board;
    if (activeBoard[cellIndex] !== 0) return;

    const isCryoLocked = state.activeEffects.some(
      (e) =>
        e.cardId === 'cryo_lock' &&
        e.casterSlot === opponentSlot &&
        e.expiresAt > now &&
        e.lockedCells?.includes(cellIndex)
    );
    if (isCryoLocked) return;

    const isCorrect = state.solution[cellIndex] === digit;
    player.focusedSector = getSector(cellIndex);

    if (!isCorrect) {
      const penalty = state.queueType === 'ranked' ? 60 : 50;
      player.score = Math.max(0, player.score - penalty);
      player.mistakes += 1;
      player.combo = 0;
      player.comboExpiresAt = 0;
      player.energy = Math.max(0, player.energy - 1);
      const lockoutMs =
        state.queueType === 'ranked'
          ? 3500 + Math.min(3, player.mistakes - 1) * 1500
          : 3000;
      player.lockoutUntil = now + lockoutMs;

      this.pushTelemetry(state, {
        kind: 'lockout',
        actorSlot: slot,
        headline: `${player.handle} misfired! (${(lockoutMs / 1000).toFixed(1)}s Overheat)`,
      });

      this.saveState(state);
      this.broadcast({
        type: 'move_result',
        slot,
        cellIndex,
        seq,
        correct: false,
        pointsDelta: -penalty,
        snapshot: this.toPublicSnapshot(state),
      });
      return;
    }

    activeBoard[cellIndex] = digit;
    if (state.rulesMode === 'dominion') {
      state.cellOwners[cellIndex] = slot;
    }
    player.cellsSolved += 1;

    const hasOverclock = state.activeEffects.some(
      (e) => e.cardId === 'overclock' && e.casterSlot === slot && e.expiresAt > now
    );

    if (hasOverclock || player.comboExpiresAt > now) {
      player.combo += 1;
    } else {
      player.combo = 1;
    }
    player.comboExpiresAt = now + (hasOverclock ? 14000 : 9000);

    const isNexus = state.nexusCells.includes(cellIndex);
    const basePoints = isNexus ? 200 : 100;
    const comboMult = 1 + Math.min(player.combo - 1, 6) * 0.15;
    let earnedPoints = Math.round(basePoints * comboMult);

    const surge = state.activeEffects.find(
      (e) =>
        e.cardId === 'sovereign_surge' &&
        e.casterSlot === slot &&
        e.expiresAt > now &&
        (e.remainingCharges ?? 0) > 0
    );
    if (surge) {
      earnedPoints *= 2;
      surge.remainingCharges = (surge.remainingCharges ?? 1) - 1;
      if (surge.remainingCharges <= 0) {
        state.activeEffects = state.activeEffects.filter((e) => e.id !== surge.id);
      }
    }

    const sectorIdx = getSector(cellIndex);
    const opponentHasPresenceInSector =
      state.rulesMode === 'dominion' &&
      getSectorCells(sectorIdx).some((idx) => state.cellOwners[idx] === opponentSlot);
    const opponentSiphon = state.activeEffects.find(
      (e) => e.cardId === 'siphon_pulse' && e.casterSlot === opponentSlot && e.expiresAt > now
    );
    if (opponent && opponentHasPresenceInSector && opponentSiphon) {
      const siphoned = Math.round(earnedPoints * 0.35);
      earnedPoints -= siphoned;
      opponent.score += siphoned;
      opponent.energy = Math.min(10, opponent.energy + 1);
    }

    const ortho = getOrthogonalNeighbors(cellIndex);
    for (const eff of state.activeEffects) {
      if (eff.cardId === 'cryo_lock' && eff.casterSlot === opponentSlot && eff.lockedCells) {
        eff.lockedCells = eff.lockedCells.filter((locked) => !ortho.includes(locked));
      }
    }
    state.activeEffects = state.activeEffects.filter(
      (e) => e.cardId !== 'cryo_lock' || (e.lockedCells && e.lockedCells.length > 0)
    );

    const houses = checkHouseCompletions(activeBoard, cellIndex);
    let houseBonus = 0;
    if (houses.rowCompleted) houseBonus += 80;
    if (houses.colCompleted) houseBonus += 80;

    let sectorCaptured: number | undefined;
    let triadCaptured: [number, number, number] | undefined;

    if (state.rulesMode === 'dominion') {
      const secResult = this.evaluateSectorOwnership(state, sectorIdx, slot);
      if (secResult.justCapturedBy === slot) {
        sectorCaptured = sectorIdx;
        const secPts = hasOverclock ? 190 : 150;
        houseBonus += secPts;
        this.pushTelemetry(state, {
          kind: 'sector',
          actorSlot: slot,
          headline: `${player.handle} captured Sector ${sectorIdx + 1}! (+${secPts})`,
        });

        for (const triad of SECTOR_TRIADS) {
          if (
            triad.includes(sectorIdx) &&
            triad.every((s) => state.sectorOwners[s] === slot) &&
            !state.triadsClaimed.some(
              (t) =>
                t.slot === slot &&
                t.sectors[0] === triad[0] &&
                t.sectors[1] === triad[1] &&
                t.sectors[2] === triad[2]
            )
          ) {
            state.triadsClaimed.push({ slot, sectors: triad });
            triadCaptured = triad;
            houseBonus += 250;
            this.pushTelemetry(state, {
              kind: 'triad',
              actorSlot: slot,
              headline: `TRIAD COMBO! ${player.handle} linked Sectors ${triad.map((n) => n + 1).join('–')} (+250)`,
            });
          }
        }
      }
    } else if (houses.sectorCompleted) {
      houseBonus += 120;
    }

    const totalDelta = earnedPoints + houseBonus;
    player.score += totalDelta;

    const energyGain =
      1 + (isNexus ? 1 : 0) + (houses.rowCompleted || houses.colCompleted || houses.sectorCompleted ? 1 : 0);
    player.energy = Math.min(10, player.energy + energyGain);

    if (isNexus) {
      this.pushTelemetry(state, {
        kind: 'nexus',
        actorSlot: slot,
        headline: `${player.handle} hit a 2x NEXUS! (+${totalDelta})`,
      });
    }

    this.saveState(state);

    this.broadcast({
      type: 'move_result',
      slot,
      cellIndex,
      digit,
      seq,
      correct: true,
      pointsDelta: totalDelta,
      sectorCaptured,
      triadCaptured,
      snapshot: this.toPublicSnapshot(state),
    });

    const boardComplete = activeBoard.every((v) => v !== 0);
    if (boardComplete) {
      const reason =
        state.rulesMode === 'sprint'
          ? `${player.handle} finished the Sprint grid first!`
          : 'All 81 grid cells conquered!';
      await this.finishMatch(state, reason, state.rulesMode === 'sprint' ? slot : undefined);
    }
  }

  private evaluateSectorOwnership(
    state: InternalRoomState,
    sectorIdx: number,
    lastMover: 'A' | 'B'
  ): { justCapturedBy: 'A' | 'B' | null } {
    if (state.sectorOwners[sectorIdx] === 'A' || state.sectorOwners[sectorIdx] === 'B') {
      return { justCapturedBy: null };
    }

    const cells = getSectorCells(sectorIdx);
    let playable = 0;
    let countA = 0;
    let countB = 0;
    let emptyLeft = 0;

    for (const idx of cells) {
      const owner = state.cellOwners[idx];
      if (owner !== 'given') {
        playable++;
        if (owner === 'A') countA++;
        else if (owner === 'B') countB++;
        else emptyLeft++;
      }
    }

    if (playable === 0) return { justCapturedBy: null };
    const majority = Math.floor(playable / 2) + 1;

    if (countA >= majority) {
      state.sectorOwners[sectorIdx] = 'A';
      return { justCapturedBy: 'A' };
    }
    if (countB >= majority) {
      state.sectorOwners[sectorIdx] = 'B';
      return { justCapturedBy: 'B' };
    }
    if (emptyLeft === 0 && countA === countB) {
      state.sectorOwners[sectorIdx] = lastMover;
      return { justCapturedBy: lastMover };
    }

    return { justCapturedBy: null };
  }

  private async handleCastCard(
    state: InternalRoomState,
    slot: 'A' | 'B',
    cardId: CardId,
    targetSector?: number
  ): Promise<void> {
    if (state.status !== 'active' || !state.cardsEnabled) return;
    const player = state.players[slot];
    const opponentSlot: 'A' | 'B' = slot === 'A' ? 'B' : 'A';
    const opponent = state.players[opponentSlot];
    if (!player || !player.equippedCards.includes(cardId)) return;

    const card = TACTICAL_CARDS[cardId];
    const now = Date.now();

    if (player.energy < card.energyCost) return;
    if ((player.cardCooldowns[cardId] ?? 0) > now) return;
    if (now - player.lastCardCastAt < 3000) return;

    player.energy -= card.energyCost;
    player.lastCardCastAt = now;
    player.cardCooldowns[cardId] = now + card.cooldownSec * 1000;

    const isOffensive =
      cardId === 'ink_shroud' || cardId === 'candidate_static' || cardId === 'siphon_pulse';

    const opponentShielded = state.activeEffects.some(
      (e) => e.cardId === 'aegis_ward' && e.casterSlot === opponentSlot && e.expiresAt > now
    );

    if (isOffensive && opponentShielded) {
      this.pushTelemetry(state, {
        kind: 'card',
        actorSlot: opponentSlot,
        headline: `${opponent?.handle ?? 'Rival'}'s AEGIS WARD blocked ${card.name}!`,
      });
      this.saveState(state);
      this.broadcastSnapshot(state);
      return;
    }

    if (cardId === 'aegis_ward') {
      state.activeEffects = state.activeEffects.filter(
        (e) =>
          !(
            e.casterSlot === opponentSlot &&
            (e.cardId === 'ink_shroud' ||
              e.cardId === 'candidate_static' ||
              e.cardId === 'siphon_pulse')
          )
      );
    }

    let resolvedSector = targetSector ?? opponent?.focusedSector ?? player.focusedSector ?? 4;
    let lockedCells: number[] | undefined;
    let logicHintCell: number | undefined;

    if (cardId === 'cryo_lock') {
      resolvedSector = targetSector ?? player.focusedSector ?? 4;
      const candidates = getSectorCells(resolvedSector).filter((idx) => state.board[idx] === 0);
      lockedCells = candidates.slice(0, 2);
    } else if (cardId === 'logic_lens') {
      const targetBoard = state.rulesMode === 'sprint' ? player.sprintBoard! : state.board;
      const best = findBestLogicalCell(targetBoard);
      if (best) {
        logicHintCell = best.cellIndex;
        resolvedSector = getSector(best.cellIndex);
      }
    }

    const effect: ActiveCardEffect = {
      id: crypto.randomUUID(),
      cardId,
      casterSlot: slot,
      targetSlot: isOffensive || cardId === 'cryo_lock' ? opponentSlot : slot,
      targetSector: resolvedSector,
      lockedCells,
      remainingCharges: cardId === 'sovereign_surge' ? 3 : undefined,
      expiresAt: now + card.durationSec * 1000,
    };

    state.activeEffects.push(effect);
    this.pushTelemetry(state, {
      kind: 'card',
      actorSlot: slot,
      headline: `${player.handle} unleashed ${card.name.toUpperCase()}!`,
      detail: card.tagline,
    });

    this.saveState(state);

    this.broadcast({
      type: 'card_cast',
      effect,
      cardName: card.name,
      casterHandle: player.handle,
      logicHintCell,
      snapshot: this.toPublicSnapshot(state),
    });
  }

  private async finishMatch(
    state: InternalRoomState,
    reason: string,
    forcedWinner?: 'A' | 'B'
  ): Promise<void> {
    if (state.status === 'finished') return;
    state.status = 'finished';
    state.winReason = reason;

    const pA = state.players.A;
    const pB = state.players.B;

    if (forcedWinner) {
      state.winnerSlot = forcedWinner;
    } else if (pA && pB) {
      if (pA.score > pB.score) state.winnerSlot = 'A';
      else if (pB.score > pA.score) state.winnerSlot = 'B';
      else state.winnerSlot = 'draw';
    } else {
      state.winnerSlot = pA ? 'A' : 'B';
    }

    await this.ctx.storage.deleteAlarm();
    // Broadcast finished state IMMEDIATELY in 0ms, and settle MMR to Supabase without blocking UI!
    this.saveState(state);
    this.broadcastSnapshot(state);

    this.ctx.waitUntil(
      this.settleMatchToSupabase(state).then(() => {
        if (state.mmrDeltas) {
          this.saveState(state);
          this.broadcastSnapshot(state);
        }
      })
    );
  }

  private async settleMatchToSupabase(state: InternalRoomState): Promise<void> {
    if (state.settled || !state.players.A || !state.players.B) return;
    state.settled = true;

    const pA = state.players.A;
    const pB = state.players.B;
    const samePlayerSelfTest = pA.playerId === pB.playerId;

    const effectiveQueueType: QueueType =
      (pB.isBot || samePlayerSelfTest) && state.queueType === 'ranked'
        ? 'casual'
        : state.queueType;

    const sectorsA = state.sectorOwners.filter((s) => s === 'A').length;
    const sectorsB = state.sectorOwners.filter((s) => s === 'B').length;
    const durationSec = state.startedAt
      ? Math.max(1, Math.round((Date.now() - state.startedAt) / 1000))
      : 0;

    const isUuid = (id: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

    const uuidA = !pA.isBot && isUuid(pA.playerId) ? pA.playerId : null;
    const uuidB = !pB.isBot && !samePlayerSelfTest && isUuid(pB.playerId) ? pB.playerId : null;
    const winnerUuid =
      state.winnerSlot === 'A' ? uuidA : state.winnerSlot === 'B' ? uuidB : null;

    const ledgerCode =
      state.roundNumber > 1 ? `${state.roomCode}-R${state.roundNumber}` : state.roomCode;

    if (!this.env.WORKER_SETTLEMENT_SECRET || !this.env.SUPABASE_URL) return;

    try {
      const resp = await fetch(`${this.env.SUPABASE_URL}/rest/v1/rpc/settle_multiplayer_match`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: this.env.SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${this.env.SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({
          p_settlement_key: this.env.WORKER_SETTLEMENT_SECRET,
          p_room_code: ledgerCode,
          p_queue_type: effectiveQueueType,
          p_rules_mode: state.rulesMode,
          p_difficulty: state.difficulty,
          p_player_a_id: uuidA,
          p_player_a_handle: pA.handle,
          p_player_a_score: pA.score,
          p_player_a_sectors: sectorsA,
          p_player_b_id: uuidB,
          p_player_b_handle: pB.handle,
          p_player_b_score: pB.score,
          p_player_b_sectors: sectorsB,
          p_winner_id: winnerUuid,
          p_duration_sec: durationSec,
        }),
      });

      if (resp.ok) {
        const result = (await resp.json()) as {
          player_a_mmr_delta?: number;
          player_b_mmr_delta?: number;
        };
        state.mmrDeltas = {
          A: result.player_a_mmr_delta ?? 0,
          B: result.player_b_mmr_delta ?? 0,
        };
      } else {
        console.error(
          JSON.stringify({
            message: 'supabase_settlement_failed',
            status: resp.status,
            roomCode: ledgerCode,
          })
        );
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          message: 'supabase_settlement_exception',
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  }

  private async handleRematch(state: InternalRoomState): Promise<void> {
    state.roundNumber = (state.roundNumber ?? 1) + 1;
    const seed = `${state.roomCode}-r${state.roundNumber}-${crypto.randomUUID()}`;
    const puzzle = generatePuzzle(seed, state.difficulty, { nexusCount: 6 });

    state.seed = seed;
    state.givens = puzzle.givens;
    state.solution = puzzle.solution;
    state.board = [...puzzle.givens];
    state.cellOwners = puzzle.givens.map((v) => (v !== 0 ? 'given' : null));
    state.nexusCells = puzzle.nexusCells;
    state.sectorOwners = new Array(9).fill(null);
    state.triadsClaimed = [];
    state.activeEffects = [];
    state.winnerSlot = null;
    state.winReason = undefined;
    state.mmrDeltas = undefined;
    state.settled = false;

    for (const slot of ['A', 'B'] as const) {
      const p = state.players[slot];
      if (p) {
        p.score = 0;
        p.cellsSolved = 0;
        p.mistakes = 0;
        p.combo = 0;
        p.comboExpiresAt = 0;
        p.energy = 0;
        p.lockoutUntil = 0;
        p.cardCooldowns = {};
        p.lastCardCastAt = 0;
        p.sprintBoard = [...puzzle.givens];
      }
    }

    this.pushTelemetry(state, {
      kind: 'system',
      headline: `Round ${state.roundNumber} starting — new grid loaded!`,
    });

    await this.startCountdown(state);
    this.broadcastSnapshot(state);
  }

  private pushTelemetry(state: InternalRoomState, partial: Omit<TelemetryEvent, 'id' | 'timestamp'>): void {
    state.telemetryFeed = [
      {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        ...partial,
      },
      ...state.telemetryFeed.slice(0, 10),
    ];
  }

  private sendTo(ws: WebSocket, msg: RoomToClientMessage): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Ignore closed socket
    }
  }

  private broadcastExcept(excludeWs: WebSocket, msg: RoomToClientMessage): void {
    const raw = JSON.stringify(msg);
    for (const sock of this.ctx.getWebSockets()) {
      if (sock === excludeWs) continue;
      try {
        sock.send(raw);
      } catch {
        // Ignore
      }
    }
  }

  private broadcast(msg: RoomToClientMessage): void {
    const raw = JSON.stringify(msg);
    for (const sock of this.ctx.getWebSockets()) {
      try {
        sock.send(raw);
      } catch {
        // Ignore
      }
    }
  }

  private broadcastSnapshot(state: InternalRoomState): void {
    const pub = this.toPublicSnapshot(state);
    for (const sock of this.ctx.getWebSockets()) {
      const att = sock.deserializeAttachment() as WsAttachment | null;
      this.sendTo(sock, {
        type: 'snapshot',
        snapshot: pub,
        assignedSlot: att?.slot ?? 'spectator',
      });
    }
  }
}
