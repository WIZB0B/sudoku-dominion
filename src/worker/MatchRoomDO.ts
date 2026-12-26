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
}

interface WsAttachment {
  sessionId: string;
  playerId: string | null;
  slot: 'A' | 'B' | 'spectator';
}

const MATCH_DURATION_MS = 6 * 60 * 1000; // 6 minutes competitive round
const COUNTDOWN_MS = 3200;

export class MatchRoomDO extends DurableObject<Env> {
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
    const rows = this.ctx.storage.sql
      .exec<{ payload: string }>('SELECT payload FROM room_store WHERE id = 1')
      .toArray();
    if (rows.length === 0) return null;
    return JSON.parse(rows[0].payload) as InternalRoomState;
  }

  private saveState(state: InternalRoomState): void {
    this.ctx.storage.sql.exec(
      'INSERT INTO room_store (id, payload) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload',
      JSON.stringify(state)
    );
  }

  private toPublicSnapshot(state: InternalRoomState): PublicRoomSnapshot {
    const now = Date.now();
    const activeEffects = state.activeEffects.filter((e) => e.expiresAt > now);
    const { solution: _hidden, seed: _seed, settled: _settled, ...pub } = state;
    return {
      ...pub,
      activeEffects,
      serverNow: now,
    };
  }

  async initRoom(params: {
    roomCode: string;
    queueType: QueueType;
    rulesMode: MultiplayerRulesMode;
    difficulty: Difficulty;
    cardsEnabled: boolean;
  }): Promise<PublicRoomSnapshot> {
    const existing = this.loadState();
    if (existing) {
      return this.toPublicSnapshot(existing);
    }

    const seed = `${params.roomCode}-${crypto.randomUUID()}`;
    const effectiveDifficulty: Difficulty =
      params.queueType === 'ranked' ? 'hard' : params.difficulty;
    const effectiveMode: MultiplayerRulesMode =
      params.queueType === 'ranked' ? 'dominion' : params.rulesMode;

    const puzzle = generatePuzzle(seed, effectiveDifficulty, { nexusCount: 6 });

    const initial: InternalRoomState = {
      roomCode: params.roomCode,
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
          headline: `Room ${params.roomCode} initialized (${effectiveMode.toUpperCase()} • ${effectiveDifficulty.replace('_', ' ').toUpperCase()})`,
        },
      ],
      players: { A: null, B: null },
      winnerSlot: null,
      settled: false,
    };

    this.saveState(initial);
    console.log(
      JSON.stringify({
        message: 'room_initialized',
        roomCode: params.roomCode,
        queueType: params.queueType,
        rulesMode: effectiveMode,
        difficulty: effectiveDifficulty,
      })
    );
    return this.toPublicSnapshot(initial);
  }

  async getSnapshot(): Promise<PublicRoomSnapshot | null> {
    const state = this.loadState();
    return state ? this.toPublicSnapshot(state) : null;
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      const snap = await this.getSnapshot();
      if (!snap) return Response.json({ error: 'Room not found' }, { status: 404 });
      return Response.json(snap);
    }

    const state = this.loadState();
    if (!state) {
      return new Response('Room not initialized', { status: 404 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    const attachment: WsAttachment = {
      sessionId: crypto.randomUUID(),
      playerId: null,
      slot: 'spectator',
    };
    server.serializeAttachment(attachment);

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
          if (p) {
            p.focusedSector = msg.sector;
            this.saveState(state);
            this.broadcastSnapshot(state);
          }
        }
        break;
      }
      case 'place_digit': {
        if (attachment.slot === 'A' || attachment.slot === 'B') {
          await this.handlePlaceDigit(state, attachment.slot, msg.cellIndex, msg.digit);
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

    // Check if another active socket still represents the same slot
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

  private async handleJoin(
    ws: WebSocket,
    attachment: WsAttachment,
    state: InternalRoomState,
    msg: Extract<ClientToRoomMessage, { type: 'join' }>
  ): Promise<void> {
    const isRanked = state.queueType === 'ranked';
    const deck = validateDeck(msg.equippedCards, isRanked);

    let assignedSlot: 'A' | 'B' | 'spectator' = 'spectator';

    if (state.players.A?.playerId === msg.playerId) {
      assignedSlot = 'A';
      state.players.A.connected = true;
      state.players.A.handle = msg.handle;
    } else if (state.players.B?.playerId === msg.playerId) {
      assignedSlot = 'B';
      state.players.B.connected = true;
      state.players.B.handle = msg.handle;
    } else if (!state.players.A) {
      assignedSlot = 'A';
      state.players.A = this.createPlayerState('A', msg.playerId, msg.handle, 'cyan', msg.mmr, msg.rankTier, deck, false, state.givens);
    } else if (!state.players.B) {
      assignedSlot = 'B';
      const secondCrest: CrestColor = state.players.A.crest === 'crimson' ? 'cyan' : 'crimson';
      state.players.B = this.createPlayerState('B', msg.playerId, msg.handle, secondCrest, msg.mmr, msg.rankTier, deck, false, state.givens);
    }

    attachment.playerId = msg.playerId;
    attachment.slot = assignedSlot;
    ws.serializeAttachment(attachment);

    if (state.status === 'waiting' && state.players.A && state.players.B) {
      await this.startCountdown(state);
    } else {
      this.saveState(state);
    }

    this.sendTo(ws, {
      type: 'snapshot',
      snapshot: this.toPublicSnapshot(state),
      assignedSlot,
    });
    this.broadcastSnapshot(state);
  }

  private createPlayerState(
    slot: 'A' | 'B',
    playerId: string,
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
    const botNames = ['Cipher-IX', 'Kuro-Automaton', 'Valkyrie-Grid', 'Solon-Echo'];
    const idx = crypto.getRandomValues(new Uint32Array(1))[0] % botNames.length;
    const baseMmr = state.players.A?.mmr ?? 1200;

    state.players.B = this.createPlayerState(
      'B',
      `bot-${crypto.randomUUID()}`,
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
      headline: `${state.players.B.handle} entered the arena!`,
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

    if (state.status === 'countdown' && state.countdownEndsAt && now >= state.countdownEndsAt) {
      state.status = 'active';
      state.startedAt = now;
      state.endsAt = now + MATCH_DURATION_MS;
      this.pushTelemetry(state, {
        kind: 'system',
        headline: 'DUEL LIVE — Claim 3x3 Sectors and chain Nexus deductions!',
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

      // If Player B is an AI Rival Bot, perform an authentic logical move tick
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
          ? 5600
          : state.difficulty === 'medium'
          ? 4500
          : state.difficulty === 'hard'
          ? 3800
          : 3300;
      const jitter = (crypto.getRandomValues(new Uint32Array(1))[0] % 1400) - 500;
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

    // Locked cells from Player A's Cryo Lock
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

    // Occasionally cast Sovereign Surge or Cryo Lock when Energy >= 5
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
    digit: number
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

    // Check if cell is frozen by opponent's Cryo Lock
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
          : 3500;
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
        correct: false,
        pointsDelta: -penalty,
        snapshot: this.toPublicSnapshot(state),
      });
      return;
    }

    // Valid deduction!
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

    // Sovereign Surge 2x check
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

    // Siphon Pulse check (if opponent cast Siphon Pulse and owns >=1 cell in this sector)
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

    // Shatter adjacent opponent Cryo Lock cells!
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
          headline: `${player.handle} captured Sector ${sectorIdx + 1}! (+${secPts} pts)`,
        });

        // Check Triad Resonance (3 captured sectors in a line)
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
              headline: `TRIAD RESONANCE! ${player.handle} linked Sectors ${triad.map((n) => n + 1).join('–')} (+250 pts)`,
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
        headline: `${player.handle} cracked a Nexus Cell! (+${totalDelta} pts, +${energyGain}⚡)`,
      });
    }

    this.saveState(state);

    this.broadcast({
      type: 'move_result',
      slot,
      cellIndex,
      digit,
      correct: true,
      pointsDelta: totalDelta,
      sectorCaptured,
      triadCaptured,
      snapshot: this.toPublicSnapshot(state),
    });

    // Check board completion
    const boardComplete = activeBoard.every((v) => v !== 0);
    if (boardComplete) {
      const reason =
        state.rulesMode === 'sprint'
          ? `${player.handle} completed the Sprint grid first!`
          : 'All 81 Dominion cells resolved!';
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
      // Completing 9th cell breaks an exact even split!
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
    if (now - player.lastCardCastAt < 3000) return; // 3s Global Card GCD

    player.energy -= card.energyCost;
    player.lastCardCastAt = now;
    player.cardCooldowns[cardId] = now + card.cooldownSec * 1000;

    const isOffensive =
      cardId === 'ink_shroud' || cardId === 'candidate_static' || cardId === 'siphon_pulse';

    // Check if opponent has Aegis Ward active
    const opponentShielded = state.activeEffects.some(
      (e) => e.cardId === 'aegis_ward' && e.casterSlot === opponentSlot && e.expiresAt > now
    );

    if (isOffensive && opponentShielded) {
      this.pushTelemetry(state, {
        kind: 'card',
        actorSlot: opponentSlot,
        headline: `${opponent?.handle ?? 'Rival'}'s AEGIS WARD deflected ${card.name}!`,
      });
      this.saveState(state);
      this.broadcastSnapshot(state);
      return;
    }

    // If casting Aegis Ward, purge active negative effects on self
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

    let chosenSector = targetSector ?? opponent?.focusedSector ?? player.focusedSector ?? 4;
    let lockedCells: number[] | undefined;
    let logicHintCell: number | undefined;

    if (cardId === 'cryo_lock') {
      chosenSector = targetSector ?? player.focusedSector ?? 4;
      const openInSector = getSectorCells(chosenSector).filter((idx) => state.board[idx] === 0);
      lockedCells = openInSector.slice(0, 2);
    } else if (cardId === 'logic_lens') {
      const activeBoard = state.rulesMode === 'sprint' ? player.sprintBoard! : state.board;
      const hint = findBestLogicalCell(activeBoard);
      if (hint) {
        logicHintCell = hint.cellIndex;
        chosenSector = getSector(hint.cellIndex);
      }
    }

    const effect: ActiveCardEffect = {
      id: crypto.randomUUID(),
      cardId,
      casterSlot: slot,
      targetSlot: isOffensive || cardId === 'cryo_lock' ? opponentSlot : slot,
      targetSector: chosenSector,
      lockedCells,
      remainingCharges: cardId === 'sovereign_surge' ? 3 : undefined,
      expiresAt: now + card.durationSec * 1000,
    };

    state.activeEffects.push(effect);
    this.pushTelemetry(state, {
      kind: 'card',
      actorSlot: slot,
      headline: `${player.handle} cast ${card.name.toUpperCase()}!`,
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
    await this.settleMatchToSupabase(state);
    this.saveState(state);
    this.broadcastSnapshot(state);
  }

  private async settleMatchToSupabase(state: InternalRoomState): Promise<void> {
    if (state.settled || !state.players.A || !state.players.B) return;
    state.settled = true;

    const pA = state.players.A;
    const pB = state.players.B;
    // Skip Ranked MMR writes against AI Sparring Bots so bots cannot be farmed for Ranked points!
    const effectiveQueueType: QueueType =
      pB.isBot && state.queueType === 'ranked' ? 'casual' : state.queueType;

    const sectorsA = state.sectorOwners.filter((o) => o === 'A').length;
    const sectorsB = state.sectorOwners.filter((o) => o === 'B').length;
    const durationSec = state.startedAt
      ? Math.max(1, Math.round((Date.now() - state.startedAt) / 1000))
      : 0;

    const isUuid = (v: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

    const uuidA = !pA.isBot && isUuid(pA.playerId) ? pA.playerId : null;
    const uuidB = !pB.isBot && isUuid(pB.playerId) ? pB.playerId : null;
    const winnerId =
      state.winnerSlot === 'A' ? uuidA : state.winnerSlot === 'B' ? uuidB : null;

    if (!this.env.WORKER_SETTLEMENT_SECRET || !this.env.SUPABASE_URL) return;

    try {
      const resp = await fetch(
        `${this.env.SUPABASE_URL}/rest/v1/rpc/settle_multiplayer_match`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: this.env.SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${this.env.SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: JSON.stringify({
            p_settlement_key: this.env.WORKER_SETTLEMENT_SECRET,
            p_room_code: state.roomCode,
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
            p_winner_id: winnerId,
            p_duration_sec: durationSec,
          }),
        }
      );

      if (resp.ok) {
        const data = (await resp.json()) as {
          player_a_mmr_delta?: number;
          player_b_mmr_delta?: number;
        };
        state.mmrDeltas = {
          A: data.player_a_mmr_delta ?? 0,
          B: data.player_b_mmr_delta ?? 0,
        };
      } else {
        console.error(
          JSON.stringify({
            message: 'supabase_settlement_failed',
            status: resp.status,
            roomCode: state.roomCode,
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
    const newSeed = `${state.roomCode}-rematch-${crypto.randomUUID()}`;
    const puzzle = generatePuzzle(newSeed, state.difficulty, { nexusCount: 6 });

    state.seed = newSeed;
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
    state.roomCode = `${state.roomCode.split('-')[0]}-${crypto.randomUUID().slice(0, 3).toUpperCase()}`;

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
      headline: 'Rematch initiated — fresh puzzle seed generated!',
    });

    await this.startCountdown(state);
    this.broadcastSnapshot(state);
  }

  private pushTelemetry(
    state: InternalRoomState,
    item: Omit<TelemetryEvent, 'id' | 'timestamp'>
  ): void {
    state.telemetryFeed = [
      {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        ...item,
      },
      ...state.telemetryFeed.slice(0, 14),
    ];
  }

  private sendTo(ws: WebSocket, payload: RoomToClientMessage): void {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Closed socket
    }
  }

  private broadcast(payload: RoomToClientMessage): void {
    const encoded = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(encoded);
      } catch {
        // Ignore closed socket
      }
    }
  }

  private broadcastSnapshot(state: InternalRoomState): void {
    const snap = this.toPublicSnapshot(state);
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as WsAttachment | null;
      this.sendTo(ws, {
        type: 'snapshot',
        snapshot: snap,
        assignedSlot: att?.slot ?? 'spectator',
      });
    }
  }
}
