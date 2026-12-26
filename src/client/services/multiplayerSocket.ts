import { generateRoomCode } from '../../shared/sudokuEngine';
import type {
  CardId,
  ClientToRoomMessage,
  CrestColor,
  Difficulty,
  MultiplayerRulesMode,
  QueueType,
  RoomToClientMessage,
} from '../../shared/types';
import { getTabSessionKey } from './supabaseClient';

function getWsOrigin(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}`;
}

export interface RoomLaunchSpec {
  roomCode: string;
  queueType?: QueueType;
  rulesMode?: MultiplayerRulesMode;
  difficulty?: Difficulty;
  cardsEnabled?: boolean;
  autoBot?: boolean;
}

/**
 * Instant 0ms client-side room code generation (zero HTTP round-trip delay!).
 * Optionally fires a non-blocking edge pre-warm request in parallel.
 */
export function createMultiplayerRoomInstant(params: {
  queueType: QueueType;
  rulesMode: MultiplayerRulesMode;
  difficulty: Difficulty;
  cardsEnabled: boolean;
}): RoomLaunchSpec {
  const roomCode = generateRoomCode();
  // Fire-and-forget edge DO pre-warm (does NOT block UI transition!)
  void fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, roomCode }),
  }).catch(() => {});

  return {
    roomCode,
    ...params,
  };
}

export function connectMatchRoomSocket(params: {
  roomCode: string;
  queueType?: QueueType;
  rulesMode?: MultiplayerRulesMode;
  difficulty?: Difficulty;
  cardsEnabled?: boolean;
  autoBot?: boolean;
  player: {
    id: string;
    handle: string;
    crest: CrestColor;
    mmr: number;
    rankTier: string;
    equippedCards: CardId[];
  };
  onMessage: (msg: RoomToClientMessage) => void;
  onPingMs?: (ms: number) => void;
  onOpen?: () => void;
  onClose?: () => void;
}): {
  send: (msg: ClientToRoomMessage) => void;
  close: () => void;
} {
  const sessionKey = getTabSessionKey();
  let closedByCaller = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let lastPingSentAt = 0;
  const outbox: string[] = [];

  const buildUrl = (includeAutoBot: boolean) => {
    const qs = new URLSearchParams({
      queue: params.queueType ?? 'private',
      mode: params.rulesMode ?? 'dominion',
      diff: params.difficulty ?? 'medium',
      cards: params.cardsEnabled === false ? '0' : '1',
      pid: params.player.id,
      skey: sessionKey,
      handle: params.player.handle,
      crest: params.player.crest,
      mmr: String(params.player.mmr),
      tier: params.player.rankTier,
      deck: params.player.equippedCards.join(','),
      bot: includeAutoBot ? '1' : '0',
    });
    return `${getWsOrigin()}/api/ws/match/${encodeURIComponent(params.roomCode)}?${qs.toString()}`;
  };

  let firstConnect = true;

  const openSocket = () => {
    if (closedByCaller) return;
    const sock = new WebSocket(buildUrl(firstConnect && Boolean(params.autoBot)));
    firstConnect = false;
    ws = sock;

    sock.onopen = () => {
      lastPingSentAt = performance.now();
      sock.send('ping');
      while (outbox.length > 0) {
        const msg = outbox.shift();
        if (msg) sock.send(msg);
      }
      params.onOpen?.();
    };

    sock.onmessage = (ev) => {
      if (ev.data === 'pong') {
        if (lastPingSentAt > 0) {
          params.onPingMs?.(Math.max(1, Math.round(performance.now() - lastPingSentAt)));
        }
        return;
      }
      try {
        const parsed = JSON.parse(ev.data) as RoomToClientMessage;
        params.onMessage(parsed);
      } catch {
        // Ignore malformed frame
      }
    };

    sock.onclose = () => {
      params.onClose?.();
      if (!closedByCaller) {
        reconnectTimer = window.setTimeout(openSocket, 900);
      }
    };
  };

  openSocket();

  const heartbeat = window.setInterval(() => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      lastPingSentAt = performance.now();
      ws.send('ping');
    }
  }, 10000);

  return {
    send: (msg: ClientToRoomMessage) => {
      const raw = JSON.stringify(msg);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      } else {
        outbox.push(raw);
      }
    },
    close: () => {
      closedByCaller = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      window.clearInterval(heartbeat);
      ws?.close();
    },
  };
}

export function connectQueueSocket(params: {
  playerId: string;
  handle: string;
  mmr: number;
  queueType: 'casual' | 'ranked';
  rulesMode: MultiplayerRulesMode;
  difficulty: Difficulty;
  onQueued: (activeInQueue: number) => void;
  onMatchFound: (data: {
    roomCode: string;
    queueType?: QueueType;
    rulesMode?: MultiplayerRulesMode;
    difficulty?: Difficulty;
    autoBot?: boolean;
    opponentHandle?: string;
  }) => void;
}): {
  sparBotNow: () => void;
  leave: () => void;
} {
  const ws = new WebSocket(`${getWsOrigin()}/api/ws/queue`);
  const sessionKey = getTabSessionKey();
  let wantBotOnOpen = false;

  const heartbeat = window.setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send('ping');
    }
  }, 15000);

  ws.onopen = () => {
    ws.send(
      JSON.stringify({
        type: 'enqueue',
        playerId: params.playerId,
        sessionKey,
        handle: params.handle,
        mmr: params.mmr,
        queueType: params.queueType,
        rulesMode: params.rulesMode,
        difficulty: params.difficulty,
      })
    );
    if (wantBotOnOpen) {
      ws.send(JSON.stringify({ type: 'spar_bot' }));
    }
  };

  ws.onmessage = (ev) => {
    if (ev.data === 'pong') return;
    try {
      const data = JSON.parse(ev.data);
      if (data.type === 'queued') {
        params.onQueued(data.activeInQueue ?? 1);
      } else if (data.type === 'match_found') {
        params.onMatchFound(data);
      }
    } catch {
      // Ignore
    }
  };

  return {
    sparBotNow: () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'spar_bot' }));
      } else {
        wantBotOnOpen = true;
      }
    },
    leave: () => {
      window.clearInterval(heartbeat);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'leave' }));
      }
      ws.close();
    },
  };
}
