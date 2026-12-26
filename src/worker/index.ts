import { MatchRoomDO } from './MatchRoomDO';
import { MatchmakingDO } from './MatchmakingDO';
import type { Difficulty, MultiplayerRulesMode, QueueType } from '../shared/types';

export { MatchRoomDO, MatchmakingDO };

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      console.log(
        JSON.stringify({
          message: 'api_request',
          method: request.method,
          path: url.pathname,
        })
      );
    }

    // 1. Health & Public Config endpoint
    if (url.pathname === '/api/health') {
      return Response.json({
        ok: true,
        service: 'sudoku-dominion',
        supabaseUrl: env.SUPABASE_URL,
        timestamp: new Date().toISOString(),
      });
    }

    // 2. Create Private / Custom Multiplayer Room
    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      try {
        const body = (await request.json().catch(() => ({}))) as {
          queueType?: QueueType;
          rulesMode?: MultiplayerRulesMode;
          difficulty?: Difficulty;
          cardsEnabled?: boolean;
          roomCode?: string;
        };

        const cleanCode = (body.roomCode ?? generateRoomCode())
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 8);
        const roomCode = cleanCode.length >= 4 ? cleanCode : generateRoomCode();

        const stub = env.MATCH_ROOM.getByName(roomCode);
        const snapshot = await stub.initRoom({
          roomCode,
          queueType: body.queueType ?? 'private',
          rulesMode: body.rulesMode ?? 'dominion',
          difficulty: body.difficulty ?? 'medium',
          cardsEnabled: body.cardsEnabled ?? true,
        });

        return Response.json({ roomCode, snapshot });
      } catch (err) {
        console.error(
          JSON.stringify({
            message: 'create_room_error',
            error: err instanceof Error ? err.message : String(err),
          })
        );
        return Response.json({ error: 'Failed to create room' }, { status: 500 });
      }
    }

    // 3. Inspect or Upgrade WebSocket to MatchRoomDO: /api/ws/match/:roomCode
    const matchWs = url.pathname.match(/^\/api\/ws\/match\/([A-Za-z0-9_-]{3,16})$/);
    if (matchWs) {
      const roomCode = matchWs[1].toUpperCase();
      const stub = env.MATCH_ROOM.getByName(roomCode);
      // Ensure room exists if someone joins directly by typing a room code
      await stub.initRoom({
        roomCode,
        queueType: 'private',
        rulesMode: 'dominion',
        difficulty: 'medium',
        cardsEnabled: true,
      });
      return stub.fetch(request);
    }

    // 4. Matchmaking Queue WebSocket: /api/ws/queue
    if (url.pathname === '/api/ws/queue') {
      const stub = env.MATCHMAKING.getByName('global-matchmaker-v1');
      return stub.fetch(request);
    }

    // 5. Fallback to Static Assets SPA
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
