import React, { useEffect, useRef } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import {
  EyeOff,
  Flame,
  Gauge,
  Orbit,
  Radio,
  ScanSearch,
  Shield,
  Snowflake,
  Zap,
} from 'lucide-react';
import { TACTICAL_CARDS } from '../../../shared/cards';
import type { CardId, SkinId } from '../../../shared/types';

const SKIN_PARTICLES: Record<SkinId, { primary: string; secondary: string; isLight: boolean }> = {
  obsidian: { primary: 'rgba(34, 211, 238, 0.22)', secondary: 'rgba(244, 63, 94, 0.16)', isLight: false },
  sanctum: { primary: 'rgba(180, 83, 9, 0.17)', secondary: 'rgba(29, 78, 216, 0.14)', isLight: true },
  glacial: { primary: 'rgba(45, 212, 191, 0.24)', secondary: 'rgba(129, 140, 248, 0.18)', isLight: false },
  kyoto: { primary: 'rgba(185, 28, 28, 0.16)', secondary: 'rgba(21, 128, 61, 0.14)', isLight: true },
  astral: { primary: 'rgba(250, 204, 21, 0.22)', secondary: 'rgba(192, 132, 252, 0.2)', isLight: false },
};

/**
 * 60fps Ambient Game Stage Canvas Backdrop — floating ninefold glyphs & energy motes.
 */
export const ArenaBackdrop: React.FC<{ skin: SkinId }> = ({ skin }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const glyphs = Array.from({ length: 22 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vy: -(0.18 + Math.random() * 0.35),
      vx: (Math.random() - 0.5) * 0.2,
      char: String((i % 9) + 1),
      size: 13 + (i % 4) * 5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.006,
      alt: i % 2 === 0,
    }));

    const render = () => {
      const palette = SKIN_PARTICLES[skin] ?? SKIN_PARTICLES.obsidian;
      ctx.clearRect(0, 0, width, height);

      // Subtle arena horizon grid lines
      ctx.strokeStyle = palette.isLight ? 'rgba(120, 83, 25, 0.045)' : 'rgba(56, 189, 248, 0.045)';
      ctx.lineWidth = 1;
      const step = 72;
      for (let x = 0; x < width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      ctx.font = '700 16px "Chakra Petch", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const g of glyphs) {
        g.x += g.vx;
        g.y += g.vy;
        g.rot += g.vRot;
        if (g.y < -30) {
          g.y = height + 25;
          g.x = Math.random() * width;
        }
        if (g.x < -30) g.x = width + 25;
        if (g.x > width + 30) g.x = -25;

        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.rot);
        ctx.fillStyle = g.alt ? palette.primary : palette.secondary;
        ctx.font = `700 ${g.size}px "Chakra Petch", monospace`;
        ctx.fillText(g.char, 0, 0);
        ctx.restore();
      }

      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
    };
  }, [skin]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  );
};

/**
 * 21st.dev-inspired Mouse-Tracking Spotlight Game Panel
 */
export const SpotlightCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  accentColor?: string;
  onClick?: () => void;
}> = ({ children, className = '', style, accentColor, onClick }) => {
  const ref = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onClick={onClick}
      className={`spotlight-card ${className}`}
      style={
        {
          '--spot-color': accentColor ?? 'var(--accent-primary)',
          ...style,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
};

/**
 * Tactile 3D-Beveled Arcade Button with Shimmer Sweep & Framer Motion Spring Press
 */
export const ArcadeButton: React.FC<{
  children: React.ReactNode;
  variant?: 'cyan' | 'gold' | 'crimson' | 'emerald' | 'neutral';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  type?: 'button' | 'submit';
  fullWidth?: boolean;
  shimmer?: boolean;
  style?: React.CSSProperties;
  title?: string;
  onClick?: () => void;
}> = ({
  children,
  variant = 'cyan',
  size = 'md',
  disabled = false,
  type = 'button',
  fullWidth = false,
  shimmer = false,
  style,
  title,
  onClick,
}) => {
  return (
    <m.button
      type={type}
      disabled={disabled}
      title={title}
      onClick={onClick}
      whileHover={disabled ? undefined : { y: -1.5, filter: 'brightness(1.07)' }}
      whileTap={disabled ? undefined : { y: 2.5, scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 520, damping: 28 }}
      className={`arcade-btn arcade-btn-${variant} arcade-btn-${size} ${shimmer ? 'has-shimmer' : ''}`}
      style={{ width: fullWidth ? '100%' : undefined, ...style }}
    >
      <span className="arcade-btn-content">{children}</span>
    </m.button>
  );
};

export function renderCardEmblem(cardId: CardId, size = 24): React.ReactNode {
  switch (cardId) {
    case 'sovereign_surge':
      return <Flame size={size} />;
    case 'overclock':
      return <Gauge size={size} />;
    case 'logic_lens':
      return <ScanSearch size={size} />;
    case 'aegis_ward':
      return <Shield size={size} />;
    case 'cryo_lock':
      return <Snowflake size={size} />;
    case 'siphon_pulse':
      return <Orbit size={size} />;
    case 'ink_shroud':
      return <EyeOff size={size} />;
    case 'candidate_static':
      return <Radio size={size} />;
  }
}

/**
 * Collectible Holographic Trading Card (for Battle Hand & Armory Deck Builder)
 */
export const HoloBattleCard: React.FC<{
  cardId: CardId;
  equipped?: boolean;
  ready?: boolean;
  disabled?: boolean;
  cooldownLeftSec?: number;
  compact?: boolean;
  onClick?: () => void;
}> = ({
  cardId,
  equipped = false,
  ready = false,
  disabled = false,
  cooldownLeftSec = 0,
  compact = false,
  onClick,
}) => {
  const def = TACTICAL_CARDS[cardId];
  if (!def) return null;

  return (
    <m.button
      type="button"
      disabled={disabled}
      onClick={onClick}
      whileHover={disabled ? undefined : { y: -6, scale: 1.025 }}
      whileTap={disabled ? undefined : { y: 1, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 430, damping: 24 }}
      className={[
        'holo-card',
        compact ? 'holo-card-compact' : '',
        ready ? 'is-ready' : '',
        equipped ? 'is-equipped' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ '--card-accent': def.accentHex } as React.CSSProperties}
      title={`${def.name} (${def.energyCost}⚡): ${def.description}`}
    >
      {/* Top Bar: Mana Crystal + Slot Foil Tag */}
      <div className="holo-card-top">
        <span className="mana-crystal tabular-nums">
          {def.energyCost}
          <Zap size={10} fill="currentColor" />
        </span>
        <span className="holo-slot-tag">{def.slot}</span>
      </div>

      {/* Center Emblem */}
      <div className="holo-art-well">
        <div className="holo-art-glow" />
        <div className="holo-art-icon">{renderCardEmblem(cardId, compact ? 20 : 28)}</div>
      </div>

      {/* Name & Effect */}
      <div className="holo-card-body">
        <div className="holo-card-title">{def.name}</div>
        <div className="holo-card-tagline">{ compact ? def.tagline : def.description }</div>
      </div>

      {equipped && !compact && <div className="holo-equipped-ribbon">IN DECK</div>}

      {cooldownLeftSec > 0 && (
        <div className="holo-cooldown-veil tabular-nums">{cooldownLeftSec}s</div>
      )}
    </m.button>
  );
};

export interface CombatPopupItem {
  id: string;
  text: string;
  tone: 'cyan' | 'gold' | 'crimson' | 'emerald';
}

export const FloatingCombatOverlay: React.FC<{ items: CombatPopupItem[] }> = ({ items }) => {
  return (
    <div className="combat-popup-layer" aria-live="polite">
      <AnimatePresence>
        {items.map((item) => (
          <m.div
            key={item.id}
            initial={{ opacity: 0, y: 18, scale: 0.72 }}
            animate={{ opacity: 1, y: -26, scale: 1.05 }}
            exit={{ opacity: 0, y: -54, scale: 0.9 }}
            transition={{ duration: 0.85, ease: 'easeOut' }}
            className={`combat-popup combat-popup-${item.tone}`}
          >
            {item.text}
          </m.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
