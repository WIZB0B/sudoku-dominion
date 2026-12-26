import type { SkinId } from '../../shared/types';

const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

type SfxCueId =
  | 'select'
  | 'note'
  | 'place'
  | 'nexus'
  | 'mistake'
  | 'frost_shatter'
  | 'sector_capture'
  | 'card_cast'
  | 'boss_alert'
  | 'victory';

interface SfxManifest {
  provider: string;
  cues: Partial<Record<SfxCueId, string>>;
}

/**
 * Hybrid ElevenLabs Sample + Multi-Layered Arcade Foley Audio Engine.
 * - Preloads decoded ElevenLabs MP3 AudioBuffers from /sfx/manifest.json whenever deployed.
 * - Provides zero-latency pitch-shifted sample playback + tactile multi-layer foley fallback.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private sampleBuffers = new Map<SfxCueId, AudioBuffer>();
  private manifestChecked = false;
  private muted = false;
  private currentSkin: SkinId = 'obsidian';

  constructor() {
    if (typeof window !== 'undefined') {
      this.muted = localStorage.getItem('sd_muted') === '1';
    }
  }

  setSkin(skin: SkinId): void {
    this.currentSkin = skin;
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
      this.playSelect();
    }
    return this.muted;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.manifestChecked) {
      this.manifestChecked = true;
      void this.preloadElevenLabsSamples();
    }
    return this.ctx;
  }

  private async preloadElevenLabsSamples(): Promise<void> {
    try {
      const res = await fetch('/sfx/manifest.json');
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) return;
      const manifest = (await res.json()) as SfxManifest;
      if (!manifest?.cues || !this.ctx) return;

      await Promise.all(
        (Object.entries(manifest.cues) as [SfxCueId, string][]).map(async ([cueId, url]) => {
          try {
            const clipRes = await fetch(url);
            if (!clipRes.ok || !this.ctx) return;
            const arr = await clipRes.arrayBuffer();
            const decoded = await this.ctx.decodeAudioData(arr);
            this.sampleBuffers.set(cueId, decoded);
          } catch {
            // Keep procedural foley fallback for this cue
          }
        })
      );
    } catch {
      // Manifest not generated yet; procedural arcade foley active
    }
  }

  private playSample(cue: SfxCueId, volume = 0.7, playbackRate = 1): boolean {
    const ctx = this.ensureCtx();
    const buf = this.sampleBuffers.get(cue);
    if (!ctx || !buf) return false;

    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
    return true;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf) return this.noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.04));
    }
    this.noiseBuf = buf;
    return buf;
  }

  private triggerFoleyClick(freq = 1800, gainAmt = 0.06, q = 3.5): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainAmt, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + 0.045);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  private getWaveType(): OscillatorType {
    switch (this.currentSkin) {
      case 'glacial':
      case 'astral':
        return 'sine';
      case 'obsidian':
        return 'triangle';
      case 'kyoto':
      case 'sanctum':
      default:
        return 'triangle';
    }
  }

  private triggerTone(
    freq: number,
    durationSec: number,
    opts?: { type?: OscillatorType; gain?: number; delaySec?: number; slideToFreq?: number; detuneCents?: number }
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const start = ctx.currentTime + (opts?.delaySec ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = opts?.type ?? this.getWaveType();
    osc.frequency.setValueAtTime(freq, start);
    if (opts?.detuneCents) {
      osc.detune.setValueAtTime(opts.detuneCents, start);
    }
    if (opts?.slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(opts.slideToFreq, start + durationSec);
    }

    const peak = opts?.gain ?? 0.11;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  playSelect(): void {
    if (this.playSample('select', 0.45)) return;
    this.triggerFoleyClick(2200, 0.045, 4);
    this.triggerTone(540, 0.045, { gain: 0.04, slideToFreq: 680 });
  }

  playNoteTick(): void {
    if (this.playSample('note', 0.42)) return;
    this.triggerFoleyClick(3200, 0.035, 5);
    this.triggerTone(880, 0.035, { gain: 0.028 });
  }

  playCountdownTick(isGo = false): void {
    if (isGo) {
      this.triggerFoleyClick(1600, 0.08, 2);
      this.triggerTone(523.25, 0.22, { gain: 0.12 });
      this.triggerTone(783.99, 0.28, { gain: 0.12, delaySec: 0.03 });
      this.triggerTone(1046.5, 0.35, { gain: 0.13, delaySec: 0.06 });
    } else {
      this.triggerFoleyClick(1400, 0.05, 3);
      this.triggerTone(440, 0.12, { gain: 0.08 });
    }
  }

  playPlace(combo = 1, isNexus = false): void {
    const rate = 1 + Math.min(combo - 1, 8) * 0.045;
    if (isNexus && this.playSample('nexus', 0.72, rate)) return;
    if (!isNexus && this.playSample('place', 0.65, rate)) return;

    const idx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, combo - 1));
    const root = PENTATONIC_HZ[idx];
    this.triggerFoleyClick(1750, 0.075, 2.8);
    this.triggerTone(root, 0.16, { gain: 0.12 });
    this.triggerTone(root * 1.5, 0.14, { gain: 0.06, delaySec: 0.015, detuneCents: 5 });
    if (isNexus) {
      this.triggerTone(root * 2, 0.26, { gain: 0.1, delaySec: 0.045, type: 'sine' });
      this.triggerTone(root * 2.5, 0.28, { gain: 0.075, delaySec: 0.085, type: 'sine' });
    }
  }

  playMistake(): void {
    if (this.playSample('mistake', 0.68)) return;
    this.triggerFoleyClick(420, 0.09, 1.5);
    this.triggerTone(170, 0.2, { type: 'sawtooth', gain: 0.085, slideToFreq: 108 });
    this.triggerTone(128, 0.24, { type: 'triangle', gain: 0.08, delaySec: 0.05, slideToFreq: 86 });
  }

  playFrostShatter(): void {
    if (this.playSample('frost_shatter', 0.7)) return;
    this.triggerFoleyClick(3800, 0.11, 2.2);
    this.triggerTone(1174.66, 0.09, { type: 'sine', gain: 0.08, slideToFreq: 1760 });
    this.triggerTone(1567.98, 0.13, { type: 'sine', gain: 0.07, delaySec: 0.035, slideToFreq: 2093 });
  }

  playSectorCapture(isTriad = false): void {
    if (this.playSample('sector_capture', isTriad ? 0.85 : 0.72, isTriad ? 1.08 : 1)) return;
    const notes = isTriad ? [392.0, 493.88, 587.33, 783.99, 987.77] : [392.0, 523.25, 659.25, 783.99];
    this.triggerFoleyClick(1500, 0.08, 2);
    notes.forEach((hz, i) => {
      this.triggerTone(hz, 0.28, { delaySec: i * 0.048, gain: 0.11 });
    });
  }

  playCardCast(isDisruption = false): void {
    if (this.playSample('card_cast', 0.74, isDisruption ? 0.9 : 1.04)) return;
    this.triggerFoleyClick(2400, 0.07, 2.4);
    if (isDisruption) {
      this.triggerTone(340, 0.22, { type: 'sawtooth', gain: 0.075, slideToFreq: 185 });
      this.triggerTone(255, 0.24, { type: 'triangle', gain: 0.085, delaySec: 0.055 });
    } else {
      this.triggerTone(330, 0.22, { gain: 0.095, slideToFreq: 660 });
      this.triggerTone(660, 0.24, { gain: 0.095, delaySec: 0.06, slideToFreq: 990 });
    }
  }

  playBossAlert(): void {
    if (this.playSample('boss_alert', 0.78)) return;
    this.triggerFoleyClick(320, 0.11, 1.4);
    this.triggerTone(130.81, 0.26, { type: 'sawtooth', gain: 0.085 });
    this.triggerTone(123.47, 0.3, { type: 'sawtooth', gain: 0.085, delaySec: 0.13 });
  }

  playVictory(): void {
    if (this.playSample('victory', 0.85)) return;
    const fanfare = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((hz, idx) => {
      this.triggerTone(hz, 0.38, { delaySec: idx * 0.062, gain: 0.12 });
    });
  }
}

export const soundEngine = new SoundEngine();
