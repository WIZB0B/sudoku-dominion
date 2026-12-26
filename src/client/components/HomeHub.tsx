import React, { useState } from 'react';
import {
  Bot,
  Calendar,
  Compass,
  Crown,
  Flame,
  KeyRound,
  Layers,
  Play,
  Send,
  Star,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import { CAMPAIGN_BOSSES, getCampaignLevel } from '../../shared/campaignData';
import { SKIN_LIST } from '../../shared/skins';
import type { Difficulty, SkinId } from '../../shared/types';
import type {
  CampaignLevelRecord,
  OnlinePresenceUser,
  PlayerProfile,
} from '../services/supabaseClient';
import { getTabSessionKey } from '../services/supabaseClient';
import {
  ArcadeButton,
  HoloBattleCard,
  SpotlightCard,
} from './ui/ArcadePrimitives';

export interface HomeHubProps {
  profile: PlayerProfile;
  campaignMap: Record<number, CampaignLevelRecord>;
  onlineUsers: OnlinePresenceUser[];
  skin: SkinId;
  onChangeSkin: (skin: SkinId) => void;
  onStartClassic: (difficulty: Difficulty, customSeed?: string, customLabel?: string) => void;
  onOpenCampaign: () => void;
  onPlayCampaignLevel: (levelNum: number) => void;
  onOpenMultiplayer: (tab?: 'casual' | 'ranked' | 'private') => void;
  onInstantCreateRoom: (autoBot?: boolean) => void;
  onInstantJoinCode: (code: string) => void;
  onInstantChallenge: (user: OnlinePresenceUser) => void;
  onOpenArmory: () => void;
}

export const HomeHub: React.FC<HomeHubProps> = ({
  profile,
  campaignMap,
  onlineUsers,
  skin,
  onChangeSkin,
  onStartClassic,
  onOpenCampaign,
  onPlayCampaignLevel,
  onOpenMultiplayer,
  onInstantCreateRoom,
  onInstantJoinCode,
  onInstantChallenge,
  onOpenArmory,
}) => {
  const [quickCode, setQuickCode] = useState('');
  const mySessionKey = getTabSessionKey();

  const totalStars = Object.values(campaignMap).reduce((acc, r) => acc + (r.stars || 0), 0);
  const nextLevelNum = Math.min(
    100,
    Math.max(
      1,
      Object.keys(campaignMap).length > 0
        ? Math.max(...Object.keys(campaignMap).map(Number)) + 1
        : profile.highest_level || 1
    )
  );
  const nextLevel = getCampaignLevel(nextLevelNum);
  const nextBossNum = Math.min(100, Math.ceil(nextLevelNum / 10) * 10);
  const nextBoss = Object.values(CAMPAIGN_BOSSES).find((b) => b.levelNumber === nextBossNum);

  const liveChallengers = onlineUsers.filter((u) => u.sessionKey !== mySessionKey);
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      {/* Live Contenders Instant Challenge Bar (appears immediately whenever another player/tab is online!) */}
      {liveChallengers.length > 0 && (
        <SpotlightCard
          accentColor="#22c55e"
          style={{
            padding: '0.85rem 1.15rem',
            borderColor: 'rgba(34, 197, 94, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span className="online-pulse-dot" />
            <span className="arcade-title" style={{ fontWeight: 800, fontSize: '0.92rem' }}>
              Live Contenders Ready ({liveChallengers.length})
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {liveChallengers.slice(0, 4).map((u) => (
              <ArcadeButton
                key={u.sessionKey}
                variant="emerald"
                size="sm"
                onClick={() => onInstantChallenge(u)}
              >
                <Send size={13} /> Challenge {u.handle}
              </ArcadeButton>
            ))}
          </div>
        </SpotlightCard>
      )}

      {/* Main 2-Column Game Stage Portal */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))',
          gap: '1.15rem',
          alignItems: 'stretch',
        }}
      >
        {/* LEFT HERO PORTAL: LIVE PVP ARENA */}
        <SpotlightCard
          accentColor="var(--crest-cyan)"
          style={{
            borderColor: 'var(--border-strong)',
            background:
              'linear-gradient(145deg, var(--surface-1) 0%, color-mix(in srgb, var(--surface-2) 78%, var(--crest-cyan) 22%) 100%)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '1.15rem',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge" style={{ borderColor: 'var(--crest-cyan)', color: 'var(--crest-cyan)' }}>
                <Swords size={12} /> Real-Time 9×9 PvP
              </span>
              <span className="badge" style={{ color: 'var(--accent-secondary)' }}>
                <Crown size={12} /> {profile.rank_tier} • {profile.mmr} MMR
              </span>
            </div>

            {/* Visual VS Crest Banner */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto 1fr',
                alignItems: 'center',
                gap: '0.6rem',
                background: 'rgba(0, 0, 0, 0.22)',
                borderRadius: '16px',
                padding: '0.9rem',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <div className="player-avatar-orb" style={{ width: 38, height: 38, fontSize: '0.95rem' }}>
                  {profile.handle.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{profile.handle}</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--crest-cyan)', fontWeight: 700 }}>
                    CYAN CREST
                  </div>
                </div>
              </div>

              <div
                className="arcade-title"
                style={{
                  fontWeight: 800,
                  fontSize: '1.25rem',
                  color: '#facc15',
                  textShadow: '0 0 14px rgba(250, 204, 21, 0.5)',
                }}
              >
                VS
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--crest-crimson)' }}>
                  CHALLENGER
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                  9 SECTORS • CARDS
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <ArcadeButton
                variant="gold"
                size="lg"
                shimmer
                fullWidth
                onClick={() => onOpenMultiplayer('casual')}
              >
                <Swords size={18} /> Battle Online
              </ArcadeButton>

              <ArcadeButton
                variant="cyan"
                size="lg"
                fullWidth
                onClick={() => onOpenMultiplayer('ranked')}
              >
                <Trophy size={18} /> Ranked ({profile.mmr})
              </ArcadeButton>
            </div>
          </div>

          {/* Instant 0ms Room Creation / Room Code Join Bar */}
          <div
            style={{
              background: 'var(--surface-2)',
              borderRadius: '15px',
              padding: '0.8rem',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
            }}
          >
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <ArcadeButton
                variant="emerald"
                size="sm"
                style={{ flex: 1 }}
                onClick={() => onInstantCreateRoom(false)}
              >
                <KeyRound size={14} /> Instant Friend Room
              </ArcadeButton>

              <ArcadeButton
                variant="crimson"
                size="sm"
                style={{ flex: 1 }}
                onClick={() => onInstantCreateRoom(true)}
              >
                <Bot size={14} /> Quick Bot Duel
              </ArcadeButton>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = quickCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
                if (cleaned.length >= 4) onInstantJoinCode(cleaned);
              }}
              style={{ display: 'flex', gap: '0.45rem' }}
            >
              <input
                type="text"
                placeholder="ENTER ROOM CODE (E.G. K9X4P2)"
                value={quickCode}
                onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                maxLength={8}
                className="tabular-nums"
                style={{
                  flex: 1,
                  padding: '0.48rem 0.75rem',
                  borderRadius: '10px',
                  background: 'var(--surface-1)',
                  border: '1.5px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  letterSpacing: '0.08em',
                }}
              />
              <ArcadeButton type="submit" variant="neutral" size="sm">
                Join
              </ArcadeButton>
            </form>
          </div>
        </SpotlightCard>

        {/* RIGHT STACK: 100-LEVEL SAGA + QUICK SOLO */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          {/* SAGA WORLD PORTAL */}
          <SpotlightCard
            accentColor="var(--accent-danger)"
            style={{
              background:
                'linear-gradient(145deg, var(--surface-1), color-mix(in srgb, var(--surface-2) 82%, var(--accent-danger) 18%))',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.8rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge">
                <Compass size={12} color="var(--accent-success)" /> 100-Level Saga
              </span>
              <span className="badge tabular-nums">
                <Star size={12} fill="#facc15" color="#facc15" /> {totalStars} / 300
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <div className="arcade-title" style={{ fontSize: '1.22rem', fontWeight: 800 }}>
                  Lv. {nextLevelNum}: {nextLevel.title}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {nextLevel.chapterName} • {nextLevel.objectiveSummary}
                </div>
              </div>
              {nextBoss && (
                <button
                  type="button"
                  onClick={() => onPlayCampaignLevel(nextBossNum)}
                  className="badge"
                  style={{
                    cursor: 'pointer',
                    borderColor: nextBoss.accentColor,
                    color: nextBoss.accentColor,
                    padding: '0.35rem 0.65rem',
                  }}
                  title={`Boss Battle Lv.${nextBossNum}: ${nextBoss.name}`}
                >
                  <Flame size={13} /> Boss Lv.{nextBossNum}
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <ArcadeButton
                variant="emerald"
                size="md"
                shimmer
                style={{ flex: 1 }}
                onClick={() => onPlayCampaignLevel(nextLevelNum)}
              >
                <Play size={16} fill="currentColor" /> Play Lv. {nextLevelNum}
              </ArcadeButton>
              <ArcadeButton variant="neutral" size="md" onClick={onOpenCampaign}>
                World Map
              </ArcadeButton>
            </div>
          </SpotlightCard>

          {/* SOLO & DAILY MEDALLIONS */}
          <SpotlightCard style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="arcade-title" style={{ fontWeight: 800, fontSize: '1rem' }}>
                Classic Solo & Daily
              </span>
              <ArcadeButton
                variant="gold"
                size="sm"
                onClick={() =>
                  onStartClassic('hard', `daily-${todayIso}`, `Daily Trial (${todayIso})`)
                }
              >
                <Calendar size={13} /> Daily Grid
              </ArcadeButton>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.45rem' }}>
              {(
                [
                  { id: 'easy', label: 'Easy', clues: '40' },
                  { id: 'medium', label: 'Med', clues: '33' },
                  { id: 'hard', label: 'Hard', clues: '28' },
                  { id: 'very_hard', label: 'Expert', clues: '24' },
                ] as const
              ).map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => onStartClassic(tier.id)}
                  className="tool-btn"
                  style={{ padding: '0.6rem 0.3rem' }}
                >
                  <span style={{ fontSize: '0.84rem', fontWeight: 800 }}>{tier.label}</span>
                  <span className="tabular-nums" style={{ fontSize: '0.64rem', color: 'var(--text-secondary)' }}>
                    {tier.clues} Clues
                  </span>
                </button>
              ))}
            </div>
          </SpotlightCard>
        </div>
      </div>

      {/* EQUIPPED BATTLE HAND & QUICK SKIN STRIP */}
      <SpotlightCard style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Zap size={18} color="var(--accent-secondary)" />
            <span className="arcade-title" style={{ fontWeight: 800, fontSize: '1.02rem' }}>
              Equipped Battle Deck
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {SKIN_LIST.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeSkin(s.id)}
                title={`Switch Board Theme: ${s.name}`}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: `linear-gradient(135deg, ${s.previewSwatches[0]} 45%, ${s.previewSwatches[1]} 100%)`,
                  border:
                    s.id === skin
                      ? '2.5px solid var(--text-primary)'
                      : '1.5px solid var(--border-subtle)',
                  cursor: 'pointer',
                  transform: s.id === skin ? 'scale(1.14)' : 'scale(1)',
                }}
              />
            ))}
            <ArcadeButton variant="neutral" size="sm" onClick={onOpenArmory}>
              <Layers size={14} /> Customize Deck & Skins
            </ArcadeButton>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '0.75rem',
          }}
        >
          {profile.equipped_cards.map((cid) => (
            <HoloBattleCard key={cid} cardId={cid} compact equipped onClick={onOpenArmory} />
          ))}
        </div>
      </SpotlightCard>
    </div>
  );
};
