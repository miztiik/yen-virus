// Procedural Web Audio API music & sound effects (100% offline, zero external files)
import type { MusicTrack } from '../api/storage';
import type { VirusColor } from '../game/types';

export function getComboLevelUpNotes(comboChain: number, chainMultiplier = 1): number[] {
  const tier = Math.max(0, comboChain - 2);
  const multTier = chainMultiplier >= 2 ? Math.round(Math.log2(chainMultiplier)) : 0;
  const effectiveTier = Math.min(7, Math.max(tier, Math.max(0, multTier - 1)));
  // Bright ascending whole-tone / major pitch shift per combo multiplier tier
  const pitchFactor = Math.pow(1.12246, effectiveTier);
  const baseNotes = comboChain >= 3 ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 880.0];
  return baseNotes.map((freq) => Math.round(freq * pitchFactor * 100) / 100);
}

class ClinicSoundEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicMuted = false;
  private sfxMuted = false;
  private track: MusicTrack = 'soft';
  private loopTimer: number | null = null;
  private stepIdx = 0;

  // Shared Playful clinic marimba theme (C major):
  // - 'playful' uses crisp marimba triangle timbre, upbeat tempo (220ms), open filter
  // - 'soft' keeps the same playful phrasing & nuances at gentler felt-sine timbre, softer dynamics & warm low-pass filter
  private readonly playfulMelody: Array<number | null> = [
    523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33,
    523.25, 587.33, 659.25, 783.99, 659.25, null, 587.33, null,
    523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33,
    659.25, 587.33, 523.25, 392.0, 523.25, null, null, null,
  ];

  private readonly playfulBass: Array<number | null> = [
    261.63, null, 196.0, null, 220.0, null, 196.0, null,
    174.61, null, 196.0, null, 261.63, null, 196.0, null,
    261.63, null, 196.0, null, 174.61, null, 196.0, null,
    220.0, null, 196.0, null, 261.63, null, null, null,
  ];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = this.track === 'soft' ? 1250 : 18000;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicMuted ? 0 : 1;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxMuted ? 0 : 1;

      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    if (this.ctx && this.ctx.state === 'running') return;
    this.ensureContext();
  }

  setMuteState(musicMuted: boolean, sfxMuted: boolean): void {
    this.musicMuted = musicMuted;
    this.sfxMuted = sfxMuted;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.musicGain) {
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setValueAtTime(musicMuted ? 0 : 1, now);
      }
      if (this.sfxGain) {
        this.sfxGain.gain.cancelScheduledValues(now);
        this.sfxGain.gain.setValueAtTime(sfxMuted ? 0 : 1, now);
      }
    }
    if (musicMuted) {
      this.stopMusic();
    }
  }

  setSfxMuted(sfxMuted: boolean): void {
    this.setMuteState(this.musicMuted, sfxMuted);
  }

  setMusicMuted(musicMuted: boolean): void {
    this.setMuteState(musicMuted, this.sfxMuted);
  }

  isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  isMusicMuted(): boolean {
    return this.musicMuted;
  }

  setTrack(track: MusicTrack): void {
    if (this.track === track) return;
    this.track = track;
    if (this.ctx && this.musicFilter) {
      this.musicFilter.frequency.setValueAtTime(
        track === 'soft' ? 1250 : 18000,
        this.ctx.currentTime
      );
    }
    this.stepIdx = 0;
    if (this.loopTimer !== null) {
      this.stopMusic();
      this.startMusic();
    }
  }

  startMusic(): void {
    if (this.musicMuted || typeof window === 'undefined') return;
    if (this.loopTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const isSoft = this.track === 'soft';
    const intervalMs = isSoft ? 245 : 220;

    this.loopTimer = window.setInterval(() => {
      if (
        this.musicMuted ||
        !this.ctx ||
        this.ctx.state !== 'running' ||
        (typeof document !== 'undefined' && document.hidden)
      ) {
        return;
      }
      const now = this.ctx.currentTime;
      const leadFreq = this.playfulMelody[this.stepIdx % this.playfulMelody.length];
      const bassFreq = this.playfulBass[this.stepIdx % this.playfulBass.length];

      if (leadFreq) {
        this.playTone(
          'music',
          leadFreq,
          isSoft ? 0.19 : 0.14,
          isSoft ? 'sine' : 'triangle',
          isSoft ? 0.019 : 0.04,
          now
        );
      }
      if (bassFreq) {
        this.playTone(
          'music',
          bassFreq,
          isSoft ? 0.24 : 0.18,
          'sine',
          isSoft ? 0.014 : 0.032,
          now
        );
      }
      this.stepIdx = (this.stepIdx + 1) % this.playfulMelody.length;
    }, intervalMs);
  }

  stopMusic(): void {
    if (this.loopTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private playTone(
    bus: 'music' | 'sfx',
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime?: number,
    endFreq?: number
  ): void {
    if (bus === 'sfx' && this.sfxMuted) return;
    if (bus === 'music' && this.musicMuted) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (bus === 'music' && ctx.state !== 'running') return;
    const target = bus === 'music' ? this.musicFilter : this.sfxGain;
    if (!target) return;

    const t0 = startTime ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
    }
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(target);
    osc.onended = () => {
      try {
        osc.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
      try {
        gain.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    };
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  playMove(): void {
    if (this.sfxMuted) return;
    this.playTone('sfx', 340, 0.045, 'sine', 0.045);
  }

  playRotate(): void {
    if (this.sfxMuted) return;
    this.playTone('sfx', 460, 0.07, 'triangle', 0.06, undefined, 620);
  }

  playLock(): void {
    if (this.sfxMuted) return;
    this.playTone('sfx', 210, 0.07, 'triangle', 0.07, undefined, 140);
  }

  // Soft bubble pop when clearing capsule-only matches
  playCapsuleClear(chain = 1): void {
    if (this.sfxMuted) return;
    const base = 390 * Math.pow(1.14, Math.min(chain - 1, 5));
    this.playTone('sfx', base, 0.1, 'sine', 0.08, undefined, base * 1.35);
  }

  // Distinct, cheerful multi-note sparkle chime when curing viruses (tailored by virus color!)
  playVirusClear(virusColors: VirusColor[], chain = 1): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const chainLift = Math.pow(1.1, Math.min(chain - 1, 5));

    const hasRed = virusColors.includes('red');
    const hasYellow = virusColors.includes('yellow');
    const hasBlue = virusColors.includes('blue');

    if (hasRed && !hasYellow && !hasBlue) {
      this.playTone('sfx', 523.25 * chainLift, 0.11, 'triangle', 0.09, t0, 659.25 * chainLift);
      this.playTone('sfx', 783.99 * chainLift, 0.16, 'sine', 0.09, t0 + 0.06, 1046.5 * chainLift);
    } else if (hasYellow && !hasRed && !hasBlue) {
      this.playTone('sfx', 659.25 * chainLift, 0.09, 'sine', 0.085, t0);
      this.playTone('sfx', 880.0 * chainLift, 0.09, 'sine', 0.085, t0 + 0.05);
      this.playTone('sfx', 1174.66 * chainLift, 0.16, 'triangle', 0.085, t0 + 0.1);
    } else if (hasBlue && !hasRed && !hasYellow) {
      this.playTone('sfx', 493.88 * chainLift, 0.12, 'sine', 0.09, t0, 739.99 * chainLift);
      this.playTone('sfx', 987.77 * chainLift, 0.18, 'sine', 0.08, t0 + 0.07);
    } else {
      this.playTone('sfx', 523.25 * chainLift, 0.11, 'triangle', 0.085, t0);
      this.playTone('sfx', 659.25 * chainLift, 0.11, 'triangle', 0.085, t0 + 0.05);
      this.playTone('sfx', 783.99 * chainLift, 0.14, 'sine', 0.09, t0 + 0.1);
      this.playTone('sfx', 1046.5 * chainLift, 0.2, 'sine', 0.09, t0 + 0.15);
    }
  }

  // Dynamic pitch-shifting 'level-up' fanfare scaled by combo chain & multiplier
  playComboLevelUp(comboChain: number, chainMultiplier = 1): void {
    if (this.sfxMuted || comboChain < 2) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = getComboLevelUpNotes(comboChain, chainMultiplier);
    const t0 = ctx.currentTime + 0.04;
    const stepSec = 0.055;
    notes.forEach((freq, idx) => {
      const isLast = idx === notes.length - 1;
      this.playTone(
        'sfx',
        freq,
        isLast ? 0.2 : 0.1,
        isLast ? 'triangle' : 'sine',
        isLast ? 0.085 : 0.07,
        t0 + idx * stepSec,
        isLast ? freq * 1.06 : undefined
      );
    });
  }

  playSurge(): void {
    if (this.sfxMuted) return;
    this.playTone('sfx', 180, 0.18, 'triangle', 0.06, undefined, 280);
  }

  playWin(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone('sfx', n, 0.18, 'triangle', 0.09, ctx.currentTime + idx * 0.1);
    });
  }

  playGameOver(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((n, idx) => {
      this.playTone('sfx', n, 0.22, 'triangle', 0.08, ctx.currentTime + idx * 0.14);
    });
  }
}

export const soundEngine = new ClinicSoundEngine();
