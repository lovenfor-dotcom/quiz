/**
 * Lightweight Web Audio API sound effects & upbeat BGM engine for QuizNeo.
 * Zero external MP3 dependencies; controlled via teacher's sound toggle.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private bgmInterval: number | null = null;
  private bgmStep = 0;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(val: boolean): void {
    this.enabled = val;
    if (!val) {
      this.stopBgm();
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.14,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  public playQuestionStart(): void {
    this.playTone(523.25, 0.12, 'triangle', 0.16, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.16, 0.09);
    this.playTone(783.99, 0.22, 'triangle', 0.18, 0.18);
  }

  public playTick(urgent = false): void {
    this.playTone(urgent ? 880 : 620, 0.06, 'sine', urgent ? 0.14 : 0.08);
  }

  public playResultReveal(): void {
    this.playTone(440, 0.12, 'triangle', 0.15, 0);
    this.playTone(554.37, 0.12, 'triangle', 0.15, 0.1);
    this.playTone(659.25, 0.25, 'triangle', 0.18, 0.2);
  }

  public playFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.55 : 0.14, 'triangle', 0.2, idx * 0.11);
    });
  }

  public startBgm(): void {
    if (!this.enabled || this.bgmInterval !== null) return;
    const melody = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 392.0];
    this.bgmStep = 0;
    this.bgmInterval = window.setInterval(() => {
      if (!this.enabled) {
        this.stopBgm();
        return;
      }
      const note = melody[this.bgmStep % melody.length];
      this.playTone(note, 0.18, 'sine', 0.045);
      this.bgmStep++;
    }, 340);
  }

  public stopBgm(): void {
    if (this.bgmInterval !== null) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  }
}

export const soundEngine = new SoundEngine();
