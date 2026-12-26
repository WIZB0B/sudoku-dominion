import { MatchRoomDO } from './MatchRoomDO';
import { MatchmakingDO } from './MatchmakingDO';
import { generateRoomCode } from '../shared/sudokuEngine';
import type { Difficulty, MultiplayerRulesMode, QueueType } from '../shared/types';

export { MatchRoomDO, MatchmakingDO };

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
        service: 'sudoku',
        supabaseUrl: env.SUPABASE_URL,
        timestamp: new Date().toISOString(),
      });
    }

    // 2. Optional REST Room Creation (also supported 0-RTT directly via /api/ws/match/:code)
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

    // 3. Single-Hop Direct WebSocket Upgrade to MatchRoomDO: /api/ws/match/:roomCode
    const matchWs = url.pathname.match(/^\/api\/ws\/match\/([A-Za-z0-9_-]{3,16})$/);
    if (matchWs) {
      const roomCode = matchWs[1].toUpperCase();
      const stub = env.MATCH_ROOM.getByName(roomCode);
      // Forward directly in 1 hop — MatchRoomDO.fetch initializes & auto-joins in <0.1ms!
      return stub.fetch(request);
    }

    // 4. Matchmaking & Social Presence WebSocket: /api/ws/queue
    if (url.pathname === '/api/ws/queue') {
      const stub = env.MATCHMAKING.getByName('global-matchmaker-v1');
      return stub.fetch(request);
    }

    // 5. Edge reassembly for split immutable vendor bundles (/chunks/<file>.p0.txt ...)
    if (url.pathname.startsWith('/assets/vendor-') && url.pathname.endsWith('.js')) {
      const fileName = url.pathname.slice('/assets/'.length);
      const partPromises = Array.from({ length: 20 }, (_, i) =>
        env.ASSETS.fetch(new Request(new URL(`/chunks/${fileName}.p${i}.txt`, url.origin).toString()))
      );
      const responses = await Promise.all(partPromises);
      const parts: ArrayBuffer[] = [];
      for (const res of responses) {
        if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('text/plain')) break;
        parts.push(await res.arrayBuffer());
      }
      if (parts.length > 0) {
        return new Response(new Blob(parts), {
          status: 200,
          headers: {
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
      }
    }

    // 6. Fallback to Static Assets SPA
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
