import type { CardId, CrestColor, Difficulty, MultiplayerRulesMode, SkinId } from '../../shared/types';
import { DEFAULT_DECK, validateDeck } from '../../shared/cards';

const SUPABASE_URL = 'https://qekxpirwnqghlilcycfn.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Apyug7vLdRZF7spOZH6xuQ_zfFweZmR';

async function sbRest<T>(
  path: string,
  options?: { method?: string; body?: unknown }
): Promise<{ data: T | null; error: string | null }> {
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method: options?.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
      },
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => resp.statusText);
      return { data: null, error: txt };
    }
    const text = await resp.text();
    return { data: text ? (JSON.parse(text) as T) : null, error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : String(e) };
  }
}

export interface PlayerProfile {
  id: string;
  handle: string;
  friend_code: string;
  crest: CrestColor;
  selected_skin: SkinId;
  equipped_cards: CardId[];
  mmr: number;
  rank_tier: string;
  ranked_wins: number;
  ranked_losses: number;
  casual_wins: number;
  win_streak: number;
  campaign_stars: number;
  highest_level: number;
  bosses_defeated: number;
}

export interface CampaignLevelRecord {
  level_number: number;
  stars: number;
  best_time_sec: number;
  best_score: number;
  boss_defeated: boolean;
}

export interface FriendEntry {
  friendshipId: string;
  status: 'pending' | 'accepted';
  isIncoming: boolean;
  profile: {
    id: string;
    handle: string;
    friend_code: string;
    mmr: number;
    rank_tier: string;
    crest: CrestColor;
  };
}

export interface MatchInviteRow {
  id: string;
  from_player_id: string;
  from_handle: string;
  to_player_id: string;
  room_code: string;
  mode: MultiplayerRulesMode;
  difficulty: Difficulty;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  created_at: string;
}

export interface OnlinePresenceUser {
  playerId: string;
  sessionKey: string;
  handle: string;
  friendCode: string;
  mmr: number;
  rankTier: string;
  activity: string;
}

export interface MatchHistoryRow {
  id: string;
  room_code: string;
  queue_type: 'casual' | 'ranked' | 'private';
  rules_mode: string;
  difficulty: string;
  player_a_handle: string;
  player_a_score: number;
  player_a_sectors: number;
  player_a_mmr_delta: number;
  player_b_handle: string;
  player_b_score: number;
  player_b_sectors: number;
  player_b_mmr_delta: number;
  winner_id: string | null;
  duration_sec: number;
  created_at: string;
}

const STORAGE_ID_KEY = 'sd_player_id_v1';
const STORAGE_TOKEN_KEY = 'sd_player_token_v1';
const STORAGE_PROFILE_CACHE = 'sd_profile_cache_v1';
const STORAGE_CAMPAIGN_CACHE = 'sd_campaign_cache_v1';
const SESSION_TAB_KEY = 'sd_tab_session_v1';

const ADJECTIVES = ['Nova', 'Cyber', 'Apex', 'Koto', 'Frost', 'Blaze', 'Zen', 'Volt'];
const NOUNS = ['Ace', 'Striker', 'Cipher', 'Knight', 'Oracle', 'Ronin', 'Titan', 'Phantom'];

let activeLobbySocket: WebSocket | null = null;
const pendingLobbyFrames: string[] = [];

function randomHex(bytesLen: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(bytesLen));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getLocalCredentials(): { playerId: string; token: string } {
  let playerId = localStorage.getItem(STORAGE_ID_KEY);
  let token = localStorage.getItem(STORAGE_TOKEN_KEY);

  if (!playerId || !/^[0-9a-f-]{36}$/i.test(playerId)) {
    playerId = crypto.randomUUID();
    localStorage.setItem(STORAGE_ID_KEY, playerId);
  }
  if (!token || token.length < 24) {
    token = `sdt_${randomHex(24)}`;
    localStorage.setItem(STORAGE_TOKEN_KEY, token);
  }
  return { playerId, token };
}

export function getTabSessionKey(): string {
  const { playerId } = getLocalCredentials();
  try {
    let tabId = sessionStorage.getItem(SESSION_TAB_KEY);
    if (!tabId) {
      tabId = randomHex(4);
      sessionStorage.setItem(SESSION_TAB_KEY, tabId);
    }
    return `${playerId}:${tabId}`;
  } catch {
    return playerId;
  }
}

function generateDefaultHandle(): string {
  const r = crypto.getRandomValues(new Uint8Array(3));
  return `${ADJECTIVES[r[0] % ADJECTIVES.length]}${NOUNS[r[1] % NOUNS.length]}${(r[2] % 89) + 10}`;
}

/**
 * 0ms Synchronous Profile Loader — renders the game immediately on Frame 1!
 */
export function getInitialProfileSync(): PlayerProfile {
  const { playerId } = getLocalCredentials();
  let cached: Partial<PlayerProfile> = {};
  try {
    const cachedRaw = localStorage.getItem(STORAGE_PROFILE_CACHE);
    if (cachedRaw) cached = JSON.parse(cachedRaw);
  } catch {
    // Ignore malformed local cache
  }

  const profile: PlayerProfile = {
    id: playerId,
    handle: cached.handle ?? generateDefaultHandle(),
    friend_code: cached.friend_code ?? `SD-${playerId.slice(0, 6).toUpperCase()}`,
    crest: (cached.crest as CrestColor) ?? 'cyan',
    selected_skin: (cached.selected_skin as SkinId) ?? 'obsidian',
    equipped_cards: validateDeck(cached.equipped_cards ?? [...DEFAULT_DECK]),
    mmr: cached.mmr ?? 1200,
    rank_tier: cached.rank_tier ?? 'Silver',
    ranked_wins: cached.ranked_wins ?? 0,
    ranked_losses: cached.ranked_losses ?? 0,
    casual_wins: cached.casual_wins ?? 0,
    win_streak: cached.win_streak ?? 0,
    campaign_stars: cached.campaign_stars ?? 0,
    highest_level: cached.highest_level ?? 1,
    bosses_defeated: cached.bosses_defeated ?? 0,
  };

  localStorage.setItem(STORAGE_PROFILE_CACHE, JSON.stringify(profile));
  return profile;
}

export async function loadOrInitProfile(): Promise<PlayerProfile> {
  const { playerId, token } = getLocalCredentials();
  const initial = getInitialProfileSync();

  const { data } = await sbRest<PlayerProfile>('rpc/ensure_player_profile', {
    method: 'POST',
    body: {
      p_player_id: playerId,
      p_token: token,
      p_handle: initial.handle,
      p_crest: initial.crest,
      p_skin: initial.selected_skin,
      p_cards: initial.equipped_cards,
    },
  });

  if (data && data.id) {
    const normalized: PlayerProfile = {
      ...data,
      equipped_cards: validateDeck(data.equipped_cards ?? [...DEFAULT_DECK]),
    };
    localStorage.setItem(STORAGE_PROFILE_CACHE, JSON.stringify(normalized));
    return normalized;
  }

  return initial;
}

export async function updatePlayerPreferences(
  current: PlayerProfile,
  updates: Partial<Pick<PlayerProfile, 'handle' | 'crest' | 'selected_skin' | 'equipped_cards'>>
): Promise<PlayerProfile> {
  const { playerId, token } = getLocalCredentials();
  const merged: PlayerProfile = {
    ...current,
    ...updates,
    equipped_cards: validateDeck(updates.equipped_cards ?? current.equipped_cards),
  };
  localStorage.setItem(STORAGE_PROFILE_CACHE, JSON.stringify(merged));

  // Background cloud sync; return optimistic merged immediately if network is slow
  void sbRest<PlayerProfile>('rpc/ensure_player_profile', {
    method: 'POST',
    body: {
      p_player_id: playerId,
      p_token: token,
      p_handle: merged.handle,
      p_crest: merged.crest,
      p_skin: merged.selected_skin,
      p_cards: merged.equipped_cards,
    },
  }).then(({ data }) => {
    if (data && data.id) {
      const normalized: PlayerProfile = {
        ...data,
        equipped_cards: validateDeck(data.equipped_cards ?? merged.equipped_cards),
      };
      localStorage.setItem(STORAGE_PROFILE_CACHE, JSON.stringify(normalized));
    }
  });

  return merged;
}

export async function refreshProfileFromCloud(playerId: string): Promise<PlayerProfile | null> {
  const { data } = await sbRest<PlayerProfile[]>(`profiles?id=eq.${encodeURIComponent(playerId)}&select=*`);
  const row = data?.[0];
  if (!row) return null;
  const normalized: PlayerProfile = {
    ...row,
    equipped_cards: validateDeck(row.equipped_cards ?? [...DEFAULT_DECK]),
  };
  localStorage.setItem(STORAGE_PROFILE_CACHE, JSON.stringify(normalized));
  return normalized;
}

export function loadLocalCampaignMap(): Record<number, CampaignLevelRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_CAMPAIGN_CACHE);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function fetchCampaignProgress(
  playerId: string
): Promise<Record<number, CampaignLevelRecord>> {
  const local = loadLocalCampaignMap();
  const { data } = await sbRest<CampaignLevelRecord[]>(
    `campaign_progress?player_id=eq.${encodeURIComponent(
      playerId
    )}&select=level_number,stars,best_time_sec,best_score,boss_defeated`
  );
  if (data) {
    for (const row of data) {
      const prev = local[row.level_number];
      local[row.level_number] = {
        level_number: row.level_number,
        stars: Math.max(prev?.stars ?? 0, row.stars),
        best_time_sec: prev ? Math.min(prev.best_time_sec, row.best_time_sec) : row.best_time_sec,
        best_score: Math.max(prev?.best_score ?? 0, row.best_score),
        boss_defeated: Boolean(prev?.boss_defeated || row.boss_defeated),
      };
    }
    localStorage.setItem(STORAGE_CAMPAIGN_CACHE, JSON.stringify(local));
  }
  return local;
}

export async function recordCampaignCompletion(params: {
  levelNumber: number;
  stars: number;
  timeSec: number;
  score: number;
  isBoss: boolean;
}): Promise<{ map: Record<number, CampaignLevelRecord>; updatedProfile: PlayerProfile | null }> {
  const { playerId, token } = getLocalCredentials();
  const map = loadLocalCampaignMap();
  const prev = map[params.levelNumber];
  map[params.levelNumber] = {
    level_number: params.levelNumber,
    stars: Math.max(prev?.stars ?? 0, params.stars),
    best_time_sec: prev ? Math.min(prev.best_time_sec, params.timeSec) : params.timeSec,
    best_score: Math.max(prev?.best_score ?? 0, params.score),
    boss_defeated: Boolean(prev?.boss_defeated || params.isBoss),
  };
  localStorage.setItem(STORAGE_CAMPAIGN_CACHE, JSON.stringify(map));

  const { data } = await sbRest<PlayerProfile>('rpc/save_campaign_level', {
    method: 'POST',
    body: {
      p_player_id: playerId,
      p_token: token,
      p_level: params.levelNumber,
      p_stars: params.stars,
      p_time_sec: params.timeSec,
      p_score: params.score,
      p_boss: params.isBoss,
    },
  });

  let updatedProfile: PlayerProfile | null = null;
  if (data && data.id) {
    updatedProfile = {
      ...data,
      equipped_cards: validateDeck(data.equipped_cards ?? [...DEFAULT_DECK]),
    };
    localStorage.setItem(STORAGE_PROFILE_CACHE, JSON.stringify(updatedProfile));
  }

  return { map, updatedProfile };
}

export async function fetchLeaderboard(limit = 20): Promise<PlayerProfile[]> {
  const { data } = await sbRest<PlayerProfile[]>(`profiles?select=*&order=mmr.desc&limit=${limit}`);
  return data ?? [];
}

export async function fetchRecentMatches(limit = 12): Promise<MatchHistoryRow[]> {
  const { data } = await sbRest<MatchHistoryRow[]>(
    `match_history?select=*&order=created_at.desc&limit=${limit}`
  );
  return data ?? [];
}

export async function fetchFriendsList(playerId: string): Promise<FriendEntry[]> {
  const { data: rows } = await sbRest<
    { id: string; requester_id: string; addressee_id: string; status: 'pending' | 'accepted' }[]
  >(
    `friendships?or=(requester_id.eq.${playerId},addressee_id.eq.${playerId})&select=id,requester_id,addressee_id,status`
  );

  if (!rows || rows.length === 0) return [];
  const otherIds = rows.map((r) => (r.requester_id === playerId ? r.addressee_id : r.requester_id));
  const inClause = otherIds.join(',');
  const { data: profiles } = await sbRest<FriendEntry['profile'][]>(
    `profiles?id=in.(${inClause})&select=id,handle,friend_code,mmr,rank_tier,crest`
  );

  const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));
  const result: FriendEntry[] = [];

  for (const r of rows) {
    const otherId = r.requester_id === playerId ? r.addressee_id : r.requester_id;
    const p = profMap.get(otherId);
    if (!p) continue;
    result.push({
      friendshipId: r.id,
      status: r.status,
      isIncoming: r.addressee_id === playerId,
      profile: p,
    });
  }
  return result;
}

function sendOrQueueLobbyFrame(payload: unknown): void {
  const encoded = JSON.stringify(payload);
  if (activeLobbySocket?.readyState === WebSocket.OPEN) {
    activeLobbySocket.send(encoded);
  } else {
    pendingLobbyFrames.push(encoded);
    if (pendingLobbyFrames.length > 8) pendingLobbyFrames.shift();
  }
}

export async function sendFriendRequest(query: string): Promise<{ ok: boolean; message: string }> {
  const { playerId, token } = getLocalCredentials();
  const { data, error } = await sbRest<{
    ok: boolean;
    status?: string;
    friend_handle?: string;
    error?: string;
  }>('rpc/request_friend_by_code', {
    method: 'POST',
    body: {
      p_player_id: playerId,
      p_token: token,
      p_query: query,
    },
  });

  if (error || !data) return { ok: false, message: error ?? 'Network error.' };
  if (!data.ok) return { ok: false, message: data.error ?? 'Player not found.' };

  sendOrQueueLobbyFrame({ type: 'lobby_notify_friends' });

  if (data.status === 'already_friends') {
    return { ok: true, message: `Already friends with ${data.friend_handle}!` };
  }
  if (data.status === 'accepted') {
    return { ok: true, message: `Now friends with ${data.friend_handle}!` };
  }
  return { ok: true, message: `Friend request sent to ${data.friend_handle}!` };
}

export async function respondToFriendRequest(friendshipId: string, accept: boolean): Promise<void> {
  const { playerId, token } = getLocalCredentials();
  await sbRest('rpc/respond_friend_request', {
    method: 'POST',
    body: {
      p_player_id: playerId,
      p_token: token,
      p_friendship_id: friendshipId,
      p_accept: accept,
    },
  });
  sendOrQueueLobbyFrame({ type: 'lobby_notify_friends' });
}

/**
 * 0ms Instant Edge-WebSocket Challenge Push + Async Non-Blocking Supabase Persistence!
 */
export function sendDirectMatchInvite(params: {
  toPlayerId: string;
  toSessionKey?: string;
  roomCode: string;
  mode: MultiplayerRulesMode;
  difficulty: Difficulty;
}): void {
  const { playerId, token } = getLocalCredentials();
  const profile = getInitialProfileSync();
  const optimisticId = crypto.randomUUID();

  // 1. Push IMMEDIATELY (<1ms) over open Cloudflare Edge WebSocket!
  sendOrQueueLobbyFrame({
    type: 'lobby_notify_invite',
    toSessionKey: params.toSessionKey,
    invite: {
      id: optimisticId,
      from_player_id: playerId,
      from_handle: profile.handle,
      to_player_id: params.toPlayerId,
      room_code: params.roomCode,
      mode: params.mode,
      difficulty: params.difficulty,
      status: 'pending',
      created_at: new Date().toISOString(),
    },
  });

  // 2. Persist asynchronously to Supabase in background (never blocks UI or room launch!)
  if (params.toPlayerId !== playerId) {
    void sbRest<string>('rpc/send_match_invite', {
      method: 'POST',
      body: {
        p_player_id: playerId,
        p_token: token,
        p_to_player_id: params.toPlayerId,
        p_room_code: params.roomCode,
        p_mode: params.mode,
        p_difficulty: params.difficulty,
      },
    });
  }
}

export function respondToMatchInvite(
  inviteId: string,
  status: 'accepted' | 'declined'
): void {
  const { playerId, token } = getLocalCredentials();
  // Fire-and-forget so accepting an invite transitions into the arena in 0ms!
  void sbRest('rpc/respond_match_invite', {
    method: 'POST',
    body: {
      p_player_id: playerId,
      p_token: token,
      p_invite_id: inviteId,
      p_status: status,
    },
  });
}

export function subscribeLobbySocial(params: {
  profile: PlayerProfile;
  activity: string;
  onOnlineUsers: (users: OnlinePresenceUser[]) => void;
  onIncomingInvite: (invite: MatchInviteRow) => void;
  onFriendshipsChanged: () => void;
}): { updateActivity: (nextActivity: string) => void; cleanup: () => void } {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const sessionKey = getTabSessionKey();

  let currentActivity = params.activity;
  let closedByCaller = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  const seenInvites = new Set<string>();
  const seenRoomCodes = new Set<string>();

  const deliverInviteOnce = (inv: MatchInviteRow) => {
    const key = `${inv.from_player_id}:${inv.room_code}`;
    if (seenInvites.has(inv.id) || seenRoomCodes.has(key)) return;
    seenInvites.add(inv.id);
    seenRoomCodes.add(key);
    params.onIncomingInvite(inv);
  };

  // Recover any pending Supabase invites (<2 minutes old) if recipient just came online
  const checkMissedInvites = async () => {
    const cutoff = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const { data } = await sbRest<MatchInviteRow[]>(
      `match_invites?to_player_id=eq.${encodeURIComponent(
        params.profile.id
      )}&status=eq.pending&created_at=gte.${encodeURIComponent(cutoff)}&order=created_at.desc&limit=1`
    );
    if (data && data[0]) {
      deliverInviteOnce(data[0]);
    }
  };

  const sendTrack = () => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'lobby_track',
          playerId: params.profile.id,
          sessionKey,
          handle: params.profile.handle,
          friendCode: params.profile.friend_code,
          mmr: params.profile.mmr,
          rankTier: params.profile.rank_tier,
          activity: currentActivity,
        })
      );
      while (pendingLobbyFrames.length > 0) {
        const frame = pendingLobbyFrames.shift();
        if (frame) ws.send(frame);
      }
    }
  };

  const connect = () => {
    if (closedByCaller) return;
    const sock = new WebSocket(`${proto}//${window.location.host}/api/ws/queue`);
    ws = sock;
    activeLobbySocket = sock;

    sock.onopen = () => {
      sendTrack();
      void checkMissedInvites();
    };

    sock.onmessage = (ev) => {
      if (ev.data === 'pong') return;
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'presence_sync') {
          params.onOnlineUsers(msg.users ?? []);
        } else if (msg.type === 'incoming_invite' && msg.invite) {
          deliverInviteOnce(msg.invite);
        } else if (msg.type === 'friends_updated') {
          params.onFriendshipsChanged();
        }
      } catch {
        // Ignore
      }
    };

    sock.onclose = () => {
      if (activeLobbySocket === sock) activeLobbySocket = null;
      if (!closedByCaller) {
        reconnectTimer = window.setTimeout(connect, 1400);
      }
    };
  };

  connect();

  const heartbeat = window.setInterval(() => {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send('ping');
  }, 18000);

  return {
    updateActivity: (nextActivity: string) => {
      currentActivity = nextActivity;
      sendTrack();
    },
    cleanup: () => {
      closedByCaller = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      window.clearInterval(heartbeat);
      if (ws && activeLobbySocket === ws) activeLobbySocket = null;
      ws?.close();
    },
  };
}
