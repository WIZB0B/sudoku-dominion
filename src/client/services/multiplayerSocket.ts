import type {
  ClientToRoomMessage,
  Difficulty,
  MultiplayerRulesMode,
  QueueType,
  RoomToClientMessage,
} from '../../shared/types';

function getWsOrigin(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}`;
}

export async function createMultiplayerRoom(params: {
  queueType: QueueType;
  rulesMode: MultiplayerRulesMode;
  difficulty: Difficulty;
  cardsEnabled: boolean;
}): Promise<{ roomCode: string }> {
  const resp = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!resp.ok) {
    throw new Error('Failed to create multiplayer room');
  }
  return (await resp.json()) as { roomCode: string };
}

export function connectMatchRoomSocket(params: {
  roomCode: string;
  onMessage: (msg: RoomToClientMessage) => void;
  onOpen?: () => void;
  onClose?: () => void;
}): {
  send: (msg: ClientToRoomMessage) => void;
  close: () => void;
} {
  const ws = new WebSocket(`${getWsOrigin()}/api/ws/match/${encodeURIComponent(params.roomCode)}`);

  const heartbeat = window.setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send('ping');
    }
  }, 20000);

  ws.onopen = () => {
    params.onOpen?.();
  };

  ws.onmessage = (ev) => {
    if (ev.data === 'pong') return;
    try {
      const parsed = JSON.parse(ev.data) as RoomToClientMessage;
      params.onMessage(parsed);
    } catch {
      // Ignore malformed frame
    }
  };

  ws.onclose = () => {
    window.clearInterval(heartbeat);
    params.onClose?.();
  };

  return {
    send: (msg: ClientToRoomMessage) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(msg));
      }
    },
    close: () => {
      window.clearInterval(heartbeat);
      ws.close();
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
  onMatchFound: (data: { roomCode: string; autoBot?: boolean; opponentHandle?: string }) => void;
}): {
  sparBotNow: () => void;
  leave: () => void;
} {
  const ws = new WebSocket(`${getWsOrigin()}/api/ws/queue`);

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
        handle: params.handle,
        mmr: params.mmr,
        queueType: params.queueType,
        rulesMode: params.rulesMode,
        difficulty: params.difficulty,
      })
    );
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
