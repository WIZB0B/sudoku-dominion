import React, { useState } from 'react';
import { Check, Copy, Edit3, Send, Swords, UserPlus, X } from 'lucide-react';
import type {
  FriendEntry,
  OnlinePresenceUser,
  PlayerProfile,
} from '../services/supabaseClient';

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
  onChallengePlayer: (targetPlayerId: string, existingRoomCode?: string | null) => Promise<void>;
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

  const onlineMap = new Map(onlineUsers.map((u) => [u.playerId, u]));
  const acceptedFriends = friends.filter((f) => f.status === 'accepted');
  const incomingRequests = friends.filter((f) => f.status === 'pending' && f.isIncoming);
  const otherOnlinePlayers = onlineUsers.filter(
    (u) =>
      u.playerId !== profile.id &&
      !friends.some((f) => f.profile.id === u.playerId && f.status === 'accepted')
  );

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Profile, Friends & Challenges</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Player Identity Card */}
        <div
          style={{
            background: 'var(--surface-2)',
            borderRadius: '14px',
            padding: '0.9rem',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.55rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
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
                    padding: '0.35rem 0.55rem',
                    borderRadius: '8px',
                    background: 'var(--surface-1)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--accent-primary)',
                  }}
                />
                <button type="submit" className="primary-btn" style={{ padding: '0.35rem 0.7rem' }}>
                  Save
                </button>
              </form>
            ) : (
              <>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{profile.handle}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {profile.rank_tier} • {profile.mmr} MMR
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
                  <Edit3 size={14} /> Rename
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
              padding: '0.45rem 0.7rem',
              borderRadius: '10px',
            }}
          >
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Friend Code: <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>{profile.friend_code}</strong>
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
            placeholder="Add by Friend Code (SD-...) or Handle"
            value={friendInput}
            onChange={(e) => setFriendInput(e.target.value)}
            style={{
              flex: 1,
              padding: '0.55rem 0.75rem',
              borderRadius: '10px',
              background: 'var(--surface-2)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '0.84rem',
            }}
          />
          <button type="submit" className="primary-btn" style={{ padding: '0.55rem 0.85rem' }}>
            <UserPlus size={15} /> Add
          </button>
        </form>

        {feedback && (
          <div
            style={{
              fontSize: '0.8rem',
              padding: '0.5rem 0.75rem',
              borderRadius: '10px',
              background: 'var(--surface-2)',
              borderLeft: '3px solid var(--accent-primary)',
            }}
          >
            {feedback}
          </div>
        )}

        {/* Incoming Requests */}
        {incomingRequests.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <h3 style={{ fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-secondary)' }}>
              Incoming Friend Requests ({incomingRequests.length})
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
                  borderRadius: '10px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{req.profile.handle}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                    {req.profile.rank_tier} • {req.profile.mmr} MMR
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="primary-btn"
                    style={{ padding: '0.32rem 0.65rem', fontSize: '0.75rem' }}
                    onClick={() => onRespondFriend(req.friendshipId, true)}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ padding: '0.32rem 0.55rem', fontSize: '0.75rem' }}
                    onClick={() => onRespondFriend(req.friendshipId, false)}
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Friends List with Live Online Status & Direct Challenge */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <h3 style={{ fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
            Friends ({acceptedFriends.length})
          </h3>
          {acceptedFriends.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              No friends added yet. Share your Friend Code or invite an online player below!
            </div>
          ) : (
            acceptedFriends.map((f) => {
              const live = onlineMap.get(f.profile.id);
              return (
                <div
                  key={f.friendshipId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'var(--surface-2)',
                    padding: '0.6rem 0.75rem',
                    borderRadius: '11px',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: live ? 'var(--accent-success)' : 'var(--text-muted)',
                        }}
                      />
                      <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{f.profile.handle}</span>
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                      {live ? `Online • ${live.activity}` : 'Offline'} • {f.profile.mmr} MMR
                    </div>
                  </div>

                  <button
                    type="button"
                    className="primary-btn"
                    style={{ padding: '0.4rem 0.7rem', fontSize: '0.76rem' }}
                    onClick={async () => {
                      await onChallengePlayer(f.profile.id, activeRoomToInvite);
                      setFeedback(`Direct challenge sent to ${f.profile.handle}!`);
                    }}
                  >
                    <Swords size={13} /> {activeRoomToInvite ? `Invite (${activeRoomToInvite})` : 'Challenge'}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Live Lobby Discovery */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <h3 style={{ fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
            Online in Lobby Now ({otherOnlinePlayers.length})
          </h3>
          {otherOnlinePlayers.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Open Sudoku Dominion in another browser profile or device to see live presence here!
            </div>
          ) : (
            otherOnlinePlayers.map((u) => (
              <div
                key={u.playerId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--surface-2)',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '11px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{u.handle}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                    {u.activity} • {u.mmr} MMR
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ padding: '0.32rem 0.55rem', fontSize: '0.73rem' }}
                    onClick={async () => {
                      const res = await onAddFriend(u.friendCode);
                      setFeedback(res.message);
                    }}
                  >
                    <UserPlus size={13} />
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ padding: '0.32rem 0.65rem', fontSize: '0.73rem' }}
                    onClick={async () => {
                      await onChallengePlayer(u.playerId, activeRoomToInvite);
                      setFeedback(`Challenge sent to ${u.handle}!`);
                    }}
                  >
                    <Send size={12} /> Challenge
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
