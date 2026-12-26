import React from 'react';
import {
  Compass,
  Grid,
  Home,
  Palette,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SKIN_LIST } from '../../shared/skins';
import type { SkinId } from '../../shared/types';
import type { PlayerProfile } from '../services/supabaseClient';

export type AppScreen = 'hub' | 'classic' | 'campaign' | 'solo_play' | 'multiplayer' | 'duel_room';

export interface TopNavProps {
  screen: AppScreen;
  onNavigate: (next: 'hub' | 'classic' | 'campaign' | 'multiplayer') => void;
  skin: SkinId;
  onChangeSkin: (skin: SkinId) => void;
  muted: boolean;
  onToggleMute: () => void;
  profile: PlayerProfile | null;
  onlineCount: number;
  pendingRequestsCount: number;
  onOpenFriends: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  screen,
  onNavigate,
  skin,
  onChangeSkin,
  muted,
  onToggleMute,
  profile,
  onlineCount,
  pendingRequestsCount,
  onOpenFriends,
}) => {
  return (
    <header className="top-nav">
      <div className="top-nav-inner">
        <button type="button" className="brand-btn" onClick={() => onNavigate('hub')}>
          <div className="brand-emblem tabular-nums">9</div>
          <div>
            <span className="brand-title">SUDOKU DOMINION</span>
            <span className="brand-sub">Tactical Grid Warfare</span>
          </div>
        </button>

        <nav className="nav-pills" aria-label="Game Modes">
          <button
            type="button"
            className={`nav-pill ${screen === 'hub' ? 'active' : ''}`}
            onClick={() => onNavigate('hub')}
          >
            <Home size={15} /> Hub
          </button>
          <button
            type="button"
            className={`nav-pill ${screen === 'classic' ? 'active' : ''}`}
            onClick={() => onNavigate('classic')}
          >
            <Grid size={15} /> Classic
          </button>
          <button
            type="button"
            className={`nav-pill ${screen === 'campaign' ? 'active' : ''}`}
            onClick={() => onNavigate('campaign')}
          >
            <Compass size={15} /> Campaign (100)
          </button>
          <button
            type="button"
            className={`nav-pill ${
              screen === 'multiplayer' || screen === 'duel_room' ? 'active' : ''
            }`}
            onClick={() => onNavigate('multiplayer')}
          >
            <Swords size={15} /> Multiplayer
          </button>
        </nav>

        <div className="nav-actions">
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              background: 'var(--surface-2)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '10px',
              padding: '0.35rem 0.6rem',
              fontSize: '0.8rem',
            }}
            title="Switch Visual Board Skin & Harmonic Palette"
          >
            <Palette size={14} color="var(--accent-primary)" />
            <select
              aria-label="Board Skin"
              value={skin}
              onChange={(e) => onChangeSkin(e.target.value as SkinId)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '0.8rem',
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              {SKIN_LIST.map((s) => (
                <option
                  key={s.id}
                  value={s.id}
                  style={{ background: '#0f172a', color: '#f8fafc' }}
                >
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            title={muted ? 'Unmute Procedural Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onOpenFriends}
            title="Friends, Online Lobby & Direct Challenges"
          >
            <Users size={16} color="var(--accent-primary)" />
            <span className="tabular-nums" style={{ fontSize: '0.78rem' }}>
              {onlineCount} Online
            </span>
            {pendingRequestsCount > 0 && (
              <span
                style={{
                  background: 'var(--accent-danger)',
                  color: '#fff',
                  borderRadius: '99px',
                  padding: '0 6px',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                }}
              >
                {pendingRequestsCount}
              </span>
            )}
          </button>

          {profile && (
            <button
              type="button"
              className="icon-btn"
              onClick={onOpenFriends}
              title={`Friend Code: ${profile.friend_code} — Click to edit handle`}
            >
              <Trophy size={14} color="var(--accent-secondary)" />
              <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>{profile.handle}</span>
              <span
                className="tabular-nums"
                style={{ fontSize: '0.75rem', color: 'var(--accent-secondary)' }}
              >
                {profile.mmr} MMR
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
