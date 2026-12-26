import type { SkinId } from '../../shared/types';
import { BOARD_SKINS } from '../../shared/skins';

// C-major pentatonic ladder for non-fatiguing, uplifting combo pitch scaling
const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private skin: SkinId = 'obsidian';

  constructor() {
    if (typeof window !== 'undefined') {
      this.muted = localStorage.getItem('sd_muted') === '1';
    }
  }

  setSkin(skin: SkinId): void {
    this.skin = skin;
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (typeof window !== 'undefined') {
      localStorage.setItem('sd_muted', this.muted ? '1' : '0');
    }
    if (!this.muted) {
      this.playNoteTick();
    }
    return this.muted;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getWaveform(): OscillatorType {
    const timbre = BOARD_SKINS[this.skin]?.audioTimbre ?? 'cyber';
    switch (timbre) {
      case 'cyber':
        return 'triangle';
      case 'sanctum':
        return 'sine';
      case 'glacial':
        return 'sine';
      case 'kyoto':
        return 'triangle';
      case 'astral':
        return 'sine';
    }
  }

  playPlace(combo = 1, isNexus = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freq = PENTATONIC_HZ[Math.min(Math.max(0, combo - 1), PENTATONIC_HZ.length - 1)];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = this.getWaveform();
    osc.frequency.setValueAtTime(freq, now);
    if (isNexus) {
      osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + 0.11);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + (isNexus ? 0.34 : 0.2));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);

    // Subtle upper harmonic shimmer for Glacial / Astral / Nexus
    if (isNexus || this.skin === 'glacial' || this.skin === 'astral') {
      const over = ctx.createOscillator();
      const overGain = ctx.createGain();
      over.type = 'sine';
      over.frequency.setValueAtTime(freq * 2, now);
      overGain.gain.setValueAtTime(0.001, now);
      overGain.gain.exponentialRampToValueAtTime(0.055, now + 0.015);
      overGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.28);
      over.connect(overGain);
      overGain.connect(ctx.destination);
      over.start(now);
      over.stop(now + 0.3);
    }
  }

  playNoteTick(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.skin === 'kyoto' ? 740 : 980, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playSelect(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  playMistake(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const freq of [130, 121]) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.78, now + 0.22);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, now);

      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  }

  playFrostShatter(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // High crystalline bell triad
    [1318.5, 1760, 2093].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.025);
      gain.gain.setValueAtTime(0.08, now + idx * 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.025 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.025);
      osc.stop(now + idx * 0.025 + 0.24);
    });
  }

  playSectorCapture(isTriad = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isTriad
      ? [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98]
      : [523.25, 659.25, 783.99, 987.77];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = this.getWaveform();
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.13, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  playCardCast(offensive = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = offensive ? 'sawtooth' : 'triangle';
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(offensive ? 900 : 450, now);
    filter.frequency.exponentialRampToValueAtTime(offensive ? 320 : 1400, now + 0.28);

    osc.frequency.setValueAtTime(offensive ? 440 : 330, now);
    osc.frequency.exponentialRampToValueAtTime(offensive ? 220 : 660, now + 0.28);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playBossAlert(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.38);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  playVictory(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }
}

export const soundEngine = new SoundEngine();
