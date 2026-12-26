import React, { useState } from 'react';
import { Check, Copy, Edit3, Send, Swords, Trophy, UserPlus, X } from 'lucide-react';
import {
  getTabSessionKey,
  type FriendEntry,
  type OnlinePresenceUser,
  type PlayerProfile,
} from '../services/supabaseClient';
import { ArcadeButton } from './ui/ArcadePrimitives';

export interface FriendsDrawerProps {
  open: boolean;
  onClose: () => void;
  profile: PlayerProfile;
  onlineUsers: OnlinePresenceUser[];
  friends: FriendEntry[];
  activeRoomToInvite?: string | null;
  onUpdateHandle: (nextHandle: string) => Promise<void>;
  onAddFriend: (codeOrHandle: string) => Promise<{ ok: boolean; message: string }>;
  onRespondFriend: (friendshipId: string, accept: boolean) => Promise<void>;
  onChallengePlayer: (
    targetPlayerId: string,
    existingRoomCode?: string | null,
    targetSessionKey?: string
  ) => void;
}

export const FriendsDrawer: React.FC<FriendsDrawerProps> = ({
  open,
  onClose,
  profile,
  onlineUsers,
  friends,
  activeRoomToInvite,
  onUpdateHandle,
  onAddFriend,
  onRespondFriend,
  onChallengePlayer,
}) => {
  const [editingHandle, setEditingHandle] = useState<boolean>(false);
  const [handleDraft, setHandleDraft] = useState<string>(profile.handle);
  const [friendInput, setFriendInput] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  if (!open) return null;

  const mySessionKey = getTabSessionKey();
  const onlineByPlayer = new Map(onlineUsers.map((u) => [u.playerId, u]));
  const acceptedFriends = friends.filter((f) => f.status === 'accepted');
  const incomingRequests = friends.filter((f) => f.status === 'pending' && f.isIncoming);
  const otherOnlinePlayers = onlineUsers.filter(
    (u) =>
      u.sessionKey !== mySessionKey &&
      !friends.some((f) => f.profile.id === u.playerId && f.status === 'accepted')
  );

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="arcade-title" style={{ fontSize: '1.18rem', fontWeight: 800 }}>
            Player Card & Squad
          </h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Player Identity Shield Card */}
        <div
          style={{
            background: 'var(--surface-2)',
            borderRadius: '16px',
            padding: '0.95rem',
            border: '1.5px solid var(--border-strong)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            {editingHandle ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onUpdateHandle(handleDraft);
                  setEditingHandle(false);
                }}
                style={{ display: 'flex', gap: '0.4rem', width: '100%' }}
              >
                <input
                  type="text"
                  value={handleDraft}
                  onChange={(e) => setHandleDraft(e.target.value)}
                  maxLength={24}
                  style={{
                    flex: 1,
                    padding: '0.4rem 0.6rem',
                    borderRadius: '10px',
                    background: 'var(--surface-1)',
                    color: 'var(--text-primary)',
                    border: '1.5px solid var(--accent-primary)',
                    fontWeight: 700,
                  }}
                />
                <ArcadeButton type="submit" variant="cyan" size="sm">
                  Save
                </ArcadeButton>
              </form>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <div className="player-avatar-orb" style={{ width: 38, height: 38 }}>
                    {profile.handle.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1.02rem' }}>{profile.handle}</div>
                    <div
                      className="tabular-nums"
                      style={{
                        fontSize: '0.74rem',
                        color: 'var(--accent-secondary)',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Trophy size={11} /> {profile.rank_tier} • {profile.mmr} MMR
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    setHandleDraft(profile.handle);
                    setEditingHandle(true);
                  }}
                >
                  <Edit3 size={14} /> Tag
                </button>
              </>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--surface-1)',
              padding: '0.48rem 0.72rem',
              borderRadius: '11px',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Squad ID:{' '}
              <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {profile.friend_code}
              </strong>
            </span>
            <button
              type="button"
              className="icon-btn"
              style={{ padding: '0.25rem 0.55rem', fontSize: '0.73rem' }}
              onClick={() => {
                navigator.clipboard?.writeText(profile.friend_code).catch(() => {});
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              }}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        {/* Add Friend Form */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!friendInput.trim()) return;
            const res = await onAddFriend(friendInput.trim());
            setFeedback(res.message);
            if (res.ok) setFriendInput('');
          }}
          style={{ display: 'flex', gap: '0.45rem' }}
        >
          <input
            type="text"
            placeholder="Add by Squad ID (SD-...) or Tag"
            value={friendInput}
            onChange={(e) => setFriendInput(e.target.value)}
            style={{
              flex: 1,
              padding: '0.55rem 0.75rem',
              borderRadius: '11px',
              background: 'var(--surface-2)',
              border: '1.5px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '0.84rem',
              fontWeight: 600,
            }}
          />
          <ArcadeButton type="submit" variant="cyan" size="sm">
            <UserPlus size={14} /> Add
          </ArcadeButton>
        </form>

        {feedback && (
          <div
            style={{
              fontSize: '0.8rem',
              padding: '0.52rem 0.75rem',
              borderRadius: '11px',
              background: 'var(--surface-2)',
              borderLeft: '3px solid var(--accent-primary)',
            }}
          >
            {feedback}
          </div>
        )}

        {/* Incoming Friend Requests */}
        {incomingRequests.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <h3 className="arcade-title" style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--accent-secondary)' }}>
              Squad Invites ({incomingRequests.length})
            </h3>
            {incomingRequests.map((req) => (
              <div
                key={req.friendshipId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--surface-2)',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '12px',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>{req.profile.handle}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                    {req.profile.rank_tier} • {req.profile.mmr} MMR
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <ArcadeButton
                    variant="emerald"
                    size="sm"
                    onClick={() => onRespondFriend(req.friendshipId, true)}
                  >
                    Accept
                  </ArcadeButton>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ padding: '0.32rem 0.55rem', fontSize: '0.74rem' }}
                    onClick={() => onRespondFriend(req.friendshipId, false)}
                  >
                    Skip
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Squad Roster */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <h3 className="arcade-title" style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
            Friends ({acceptedFriends.length})
          </h3>
          {acceptedFriends.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Share your Squad ID or challenge any live contender below!
            </div>
          ) : (
            acceptedFriends.map((f) => {
              const live = onlineByPlayer.get(f.profile.id);
              return (
                <div
                  key={f.friendshipId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'var(--surface-2)',
                    padding: '0.6rem 0.75rem',
                    borderRadius: '12px',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span
                        className={live ? 'online-pulse-dot' : undefined}
                        style={
                          live
                            ? undefined
                            : {
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                background: 'var(--text-muted)',
                                display: 'inline-block',
                              }
                        }
                      />
                      <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>{f.profile.handle}</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                      {live ? `Live • ${live.activity}` : 'Offline'} • {f.profile.mmr} MMR
                    </div>
                  </div>

                  <ArcadeButton
                    variant="gold"
                    size="sm"
                    onClick={() => {
                      onChallengePlayer(f.profile.id, activeRoomToInvite, live?.sessionKey);
                      setFeedback(`Challenge beamed to ${f.profile.handle}!`);
                    }}
                  >
                    <Swords size={13} /> {activeRoomToInvite ? `Invite (${activeRoomToInvite})` : 'Duel'}
                  </ArcadeButton>
                </div>
              );
            })
          )}
        </div>

        {/* Live Lobby Discovery (supports multi-device AND multi-tab testing!) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <h3 className="arcade-title" style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
            Live in Arena Now ({otherOnlinePlayers.length})
          </h3>
          {otherOnlinePlayers.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Open Sudoku Arena on another device or tab to see live contenders here!
            </div>
          ) : (
            otherOnlinePlayers.map((u) => (
              <div
                key={u.sessionKey}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--surface-2)',
                  padding: '0.58rem 0.75rem',
                  borderRadius: '12px',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span className="online-pulse-dot" />
                    <span style={{ fontWeight: 800, fontSize: '0.88rem' }}>{u.handle}</span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                    {u.activity} • {u.mmr} MMR
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  {u.playerId !== profile.id && (
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ padding: '0.32rem 0.55rem', fontSize: '0.73rem' }}
                      onClick={async () => {
                        const res = await onAddFriend(u.friendCode);
                        setFeedback(res.message);
                      }}
                      title="Send Squad Invite"
                    >
                      <UserPlus size={13} />
                    </button>
                  )}
                  <ArcadeButton
                    variant="emerald"
                    size="sm"
                    onClick={() => {
                      onChallengePlayer(u.playerId, activeRoomToInvite, u.sessionKey);
                      setFeedback(`Challenge beamed to ${u.handle}!`);
                    }}
                  >
                    <Send size={12} /> Duel
                  </ArcadeButton>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
