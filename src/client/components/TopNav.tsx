import React from 'react';
import { m } from 'framer-motion';
import {
  Compass,
  Grid3X3,
  Home,
  Layers,
  Palette,
  Star,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SKIN_LIST } from '../../shared/skins';
import type { SkinId } from '../../shared/types';
import type { PlayerProfile } from '../services/supabaseClient';

export type AppScreen =
  | 'hub'
  | 'classic'
  | 'campaign'
  | 'solo_play'
  | 'multiplayer'
  | 'duel_room'
  | 'armory';

export interface TopNavProps {
  screen: AppScreen;
  onNavigate: (dest: AppScreen) => void;
  skin: SkinId;
  onChangeSkin: (skin: SkinId) => void;
  muted: boolean;
  onToggleMute: () => void;
  profile: PlayerProfile;
  totalStars: number;
  onlineCount: number;
  pendingRequestsCount: number;
  onOpenFriends: () => void;
}

const DOCK_ITEMS: { id: AppScreen; label: string; icon: React.ReactNode; match?: AppScreen[] }[] = [
  { id: 'hub', label: 'Play', icon: <Home size={15} /> },
  { id: 'multiplayer', label: 'Arena', icon: <Swords size={15} />, match: ['multiplayer', 'duel_room'] },
  { id: 'campaign', label: 'Saga', icon: <Compass size={15} /> },
  { id: 'classic', label: 'Solo', icon: <Grid3X3 size={15} /> },
  { id: 'armory', label: 'Cards', icon: <Layers size={15} /> },
];

export const TopNav: React.FC<TopNavProps> = ({
  screen,
  onNavigate,
  skin,
  onChangeSkin,
  muted,
  onToggleMute,
  profile,
  totalStars,
  onlineCount,
  pendingRequestsCount,
  onOpenFriends,
}) => {
  const cycleSkin = () => {
    const idx = SKIN_LIST.findIndex((s) => s.id === skin);
    const next = SKIN_LIST[(idx + 1) % SKIN_LIST.length];
    onChangeSkin(next.id);
  };

  return (
    <header className="game-hud-bar">
      <div className="game-hud-inner">
        {/* Game Crest Emblem */}
        <button type="button" className="crest-logo-btn" onClick={() => onNavigate('hub')}>
          <div className="crest-logo-box">9×9</div>
          <div>
            <div className="arcade-title" style={{ fontWeight: 800, fontSize: '1.08rem', lineHeight: 1.05 }}>
              SUDOKU <span style={{ color: 'var(--accent-primary)' }}>ARENA</span>
            </div>
            <span style={{ fontSize: '0.66rem', color: 'var(--text-secondary)', fontWeight: 700, letterSpacing: '0.08em' }}>
              LIVE PVP & SAGA
            </span>
          </div>
        </button>

        {/* Framer Motion Spring Arcade Mode Dock */}
        <nav className="hud-mode-dock" aria-label="Game Modes">
          {DOCK_ITEMS.map((item) => {
            const isActive = item.match ? item.match.includes(screen) : screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`hud-dock-tab ${isActive ? 'active' : ''}`}
                onClick={() => onNavigate(item.id)}
              >
                {isActive && (
                  <m.span
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                    className="hud-dock-pill"
                  />
                )}
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Game Currencies, Online Radar & Player Shield */}
        <div className="hud-currencies">
          <div className="hud-stat-pill tabular-nums" title="Saga Campaign Stars">
            <Star size={14} fill="#facc15" color="#facc15" />
            <span>{totalStars}</span>
          </div>

          <button
            type="button"
            className="hud-stat-pill"
            style={{ cursor: 'pointer' }}
            onClick={onOpenFriends}
            title="Live Lobby & Friends"
          >
            <span className="online-pulse-dot" />
            <span className="tabular-nums">{onlineCount} Online</span>
            {pendingRequestsCount > 0 && (
              <span
                style={{
                  background: 'var(--accent-danger)',
                  color: '#fff',
                  borderRadius: '999px',
                  padding: '0 0.38rem',
                  fontSize: '0.68rem',
                }}
              >
                {pendingRequestsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={cycleSkin}
            title={`Board Theme: ${skin.toUpperCase()} (Click to cycle)`}
            style={{ padding: '0.4rem 0.58rem' }}
          >
            <Palette size={15} />
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleMute}
            title={muted ? 'Unmute Game Audio' : 'Mute Game Audio'}
            style={{ padding: '0.4rem 0.58rem' }}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          <button type="button" className="hud-player-btn" onClick={onOpenFriends}>
            <div className="player-avatar-orb">{profile.handle.slice(0, 2).toUpperCase()}</div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.1 }}>
              <span style={{ fontSize: '0.78rem' }}>{profile.handle}</span>
              <span
                className="tabular-nums"
                style={{
                  fontSize: '0.66rem',
                  color: 'var(--accent-secondary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <Trophy size={10} /> {profile.mmr}
              </span>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
