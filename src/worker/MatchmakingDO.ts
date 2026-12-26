import { DurableObject } from 'cloudflare:workers';
import { generateRoomCode } from '../shared/sudokuEngine';
import type { Difficulty, MultiplayerRulesMode, QueueType } from '../shared/types';

interface SocketAttachment {
  kind: 'queue' | 'lobby';
  playerId: string;
  sessionKey: string;
  handle: string;
  friendCode?: string;
  mmr: number;
  rankTier?: string;
  activity?: string;
  queueType?: 'casual' | 'ranked';
  rulesMode?: MultiplayerRulesMode;
  difficulty?: Difficulty;
  joinedAt: number;
}

export class MatchmakingDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return Response.json({ activeConnections: this.ctx.getWebSockets().length });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  private broadcastLobbyPresence(): void {
    const bySession = new Map<
      string,
      {
        playerId: string;
        sessionKey: string;
        handle: string;
        friendCode: string;
        mmr: number;
        rankTier: string;
        activity: string;
      }
    >();

    const handleCounts = new Map<string, number>();
    const lobbySockets: WebSocket[] = [];

    for (const sock of this.ctx.getWebSockets()) {
      const att = sock.deserializeAttachment() as SocketAttachment | null;
      if (!att || att.kind !== 'lobby') continue;
      lobbySockets.push(sock);
      const skey = att.sessionKey || att.playerId;
      if (!bySession.has(skey)) {
        const count = (handleCounts.get(att.handle) ?? 0) + 1;
        handleCounts.set(att.handle, count);
        bySession.set(skey, {
          playerId: att.playerId,
          sessionKey: skey,
          handle: count > 1 ? `${att.handle} #${count}` : att.handle,
          friendCode: att.friendCode ?? '',
          mmr: att.mmr,
          rankTier: att.rankTier ?? 'Silver',
          activity: att.activity ?? 'In Lobby',
        });
      }
    }

    const payload = JSON.stringify({
      type: 'presence_sync',
      users: Array.from(bySession.values()),
    });

    for (const sock of lobbySockets) {
      try {
        sock.send(payload);
      } catch {
        // Ignore closed socket
      }
    }
  }

  override async webSocketClose(): Promise<void> {
    this.broadcastLobbyPresence();
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string') return;
    let msg:
      | {
          type: 'lobby_track';
          playerId: string;
          sessionKey?: string;
          handle: string;
          friendCode: string;
          mmr: number;
          rankTier: string;
          activity: string;
        }
      | {
          type: 'lobby_notify_invite';
          toSessionKey?: string;
          invite: {
            id: string;
            from_player_id: string;
            from_handle: string;
            to_player_id: string;
            room_code: string;
            mode: MultiplayerRulesMode;
            difficulty: Difficulty;
            status: 'pending';
            created_at: string;
          };
        }
      | {
          type: 'lobby_notify_friends';
          targetPlayerId?: string;
        }
      | {
          type: 'enqueue';
          playerId: string;
          sessionKey?: string;
          handle: string;
          mmr: number;
          queueType: 'casual' | 'ranked';
          rulesMode?: MultiplayerRulesMode;
          difficulty?: Difficulty;
        }
      | { type: 'leave' }
      | { type: 'spar_bot' };

    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg.type === 'lobby_track') {
      const att: SocketAttachment = {
        kind: 'lobby',
        playerId: msg.playerId,
        sessionKey: msg.sessionKey || msg.playerId,
        handle: msg.handle,
        friendCode: msg.friendCode,
        mmr: msg.mmr || 1200,
        rankTier: msg.rankTier || 'Silver',
        activity: msg.activity || 'In Lobby',
        joinedAt: Date.now(),
      };
      ws.serializeAttachment(att);
      this.broadcastLobbyPresence();
      return;
    }

    if (msg.type === 'lobby_notify_invite') {
      const encoded = JSON.stringify({
        type: 'incoming_invite',
        invite: msg.invite,
      });
      for (const sock of this.ctx.getWebSockets()) {
        if (sock === ws) continue;
        const att = sock.deserializeAttachment() as SocketAttachment | null;
        if (!att || att.kind !== 'lobby') continue;
        const matchesSession = msg.toSessionKey && att.sessionKey === msg.toSessionKey;
        const matchesPlayer = !msg.toSessionKey && att.playerId === msg.invite.to_player_id;
        if (matchesSession || matchesPlayer) {
          try {
            sock.send(encoded);
          } catch {
            // Ignore
          }
        }
      }
      return;
    }

    if (msg.type === 'lobby_notify_friends') {
      const encoded = JSON.stringify({ type: 'friends_updated' });
      for (const sock of this.ctx.getWebSockets()) {
        const att = sock.deserializeAttachment() as SocketAttachment | null;
        if (att?.kind === 'lobby') {
          try {
            sock.send(encoded);
          } catch {
            // Ignore
          }
        }
      }
      return;
    }

    if (msg.type === 'leave') {
      ws.serializeAttachment(null);
      ws.close(1000, 'Left queue');
      return;
    }

    if (msg.type === 'spar_bot') {
      const ticket = ws.deserializeAttachment() as SocketAttachment | null;
      const qType: QueueType = ticket?.queueType ?? 'casual';
      const roomCode = generateRoomCode();
      const rulesMode = ticket?.rulesMode ?? 'dominion';
      const difficulty = ticket?.difficulty ?? 'medium';

      // Pre-warm room asynchronously while notifying client in <0.1ms!
      this.ctx.waitUntil(
        this.env.MATCH_ROOM.getByName(roomCode).initRoom({
          roomCode,
          queueType: qType,
          rulesMode,
          difficulty,
          cardsEnabled: true,
        })
      );

      ws.send(
        JSON.stringify({
          type: 'match_found',
          roomCode,
          queueType: qType,
          rulesMode,
          difficulty,
          autoBot: true,
        })
      );
      return;
    }

    if (msg.type === 'enqueue') {
      const ticket: SocketAttachment = {
        kind: 'queue',
        playerId: msg.playerId,
        sessionKey: msg.sessionKey || msg.playerId,
        handle: msg.handle,
        mmr: msg.mmr || 1200,
        queueType: msg.queueType === 'ranked' ? 'ranked' : 'casual',
        rulesMode: msg.queueType === 'ranked' ? 'dominion' : msg.rulesMode ?? 'dominion',
        difficulty: msg.queueType === 'ranked' ? 'hard' : msg.difficulty ?? 'medium',
        joinedAt: Date.now(),
      };
      ws.serializeAttachment(ticket);

      let matchedSocket: WebSocket | null = null;
      let matchedTicket: SocketAttachment | null = null;

      for (const candidateWs of this.ctx.getWebSockets()) {
        if (candidateWs === ws) continue;
        const cand = candidateWs.deserializeAttachment() as SocketAttachment | null;
        if (!cand || cand.kind !== 'queue') continue;
        // Differentiate by sessionKey so 2 tabs in the same browser can match live!
        if (cand.sessionKey === ticket.sessionKey) continue;
        if (cand.queueType !== ticket.queueType) continue;

        if (ticket.queueType === 'ranked') {
          const waitSec = (Date.now() - Math.min(ticket.joinedAt, cand.joinedAt)) / 1000;
          const allowedGap = 250 + waitSec * 40;
          if (Math.abs(cand.mmr - ticket.mmr) > allowedGap) continue;
        }

        matchedSocket = candidateWs;
        matchedTicket = cand;
        break;
      }

      if (matchedSocket && matchedTicket) {
        const roomCode = generateRoomCode();
        // Pre-warm room in parallel while dispatching match_found immediately in <0.1ms!
        this.ctx.waitUntil(
          this.env.MATCH_ROOM.getByName(roomCode).initRoom({
            roomCode,
            queueType: ticket.queueType!,
            rulesMode: ticket.rulesMode!,
            difficulty: ticket.difficulty!,
            cardsEnabled: true,
          })
        );

        const payloadA = JSON.stringify({
          type: 'match_found',
          roomCode,
          queueType: ticket.queueType,
          rulesMode: ticket.rulesMode,
          difficulty: ticket.difficulty,
          opponentHandle: ticket.handle,
          opponentMmr: ticket.mmr,
        });
        const payloadB = JSON.stringify({
          type: 'match_found',
          roomCode,
          queueType: ticket.queueType,
          rulesMode: ticket.rulesMode,
          difficulty: ticket.difficulty,
          opponentHandle: matchedTicket.handle,
          opponentMmr: matchedTicket.mmr,
        });

        matchedSocket.serializeAttachment(null);
        ws.serializeAttachment(null);

        try {
          matchedSocket.send(payloadA);
        } catch {
          // Ignore
        }
        try {
          ws.send(payloadB);
        } catch {
          // Ignore
        }
      } else {
        const queueCount = this.ctx
          .getWebSockets()
          .filter((s) => (s.deserializeAttachment() as SocketAttachment | null)?.kind === 'queue')
          .length;
        ws.send(
          JSON.stringify({
            type: 'queued',
            queueType: ticket.queueType,
            activeInQueue: Math.max(1, queueCount),
          })
        );
      }
    }
  }
}
