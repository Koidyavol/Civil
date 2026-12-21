// Procedural Web Audio API sound effects for tactile grand-strategy feel

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playSelect(): void {
    this.tone(440, 320, 0.055, 'triangle', 0.06);
  }

  public playCoin(): void {
    this.tone(880, 1175, 0.09, 'sine', 0.08, 0);
    this.tone(1320, 1568, 0.14, 'sine', 0.07, 0.06);
  }

  public playBuild(): void {
    this.tone(180, 95, 0.08, 'square', 0.05, 0);
    this.tone(330, 440, 0.12, 'triangle', 0.06, 0.07);
    this.tone(523, 659, 0.18, 'triangle', 0.05, 0.14);
  }

  public playRecruit(): void {
    this.tone(140, 75, 0.09, 'sawtooth', 0.06, 0);
    this.tone(175, 90, 0.09, 'sawtooth', 0.06, 0.08);
    this.tone(240, 320, 0.12, 'triangle', 0.05, 0.16);
  }

  public playMarch(): void {
    this.tone(130, 70, 0.1, 'triangle', 0.08, 0);
    this.tone(110, 62, 0.1, 'triangle', 0.07, 0.09);
  }

  public playBattle(): void {
    // Low cannon thump + steel clash
    this.tone(115, 34, 0.24, 'sawtooth', 0.12, 0);
    this.tone(520, 180, 0.16, 'square', 0.04, 0.04);
    this.tone(92, 30, 0.2, 'triangle', 0.1, 0.12);
  }

  public playCapture(): void {
    this.tone(392, 392, 0.12, 'triangle', 0.08, 0);
    this.tone(494, 494, 0.12, 'triangle', 0.08, 0.1);
    this.tone(587, 587, 0.22, 'triangle', 0.09, 0.2);
  }

  public playWarHorn(): void {
    this.tone(146.8, 145, 0.55, 'sawtooth', 0.07, 0);
    this.tone(220, 218, 0.52, 'sawtooth', 0.05, 0.03);
    this.tone(146.8, 110, 0.45, 'triangle', 0.06, 0.35);
  }

  public playTurn(): void {
    this.tone(330, 440, 0.1, 'sine', 0.055, 0);
    this.tone(440, 523, 0.14, 'sine', 0.05, 0.07);
  }

  public playVictory(): void {
    const notes = [392, 523.25, 659.25, 783.99];
    notes.forEach((n, i) => {
      this.tone(n, n, 0.28 + i * 0.08, 'triangle', 0.08, i * 0.11);
    });
  }

  public playTech(): void {
    this.tone(523, 659, 0.12, 'sine', 0.07, 0);
    this.tone(659, 784, 0.12, 'sine', 0.07, 0.08);
    this.tone(784, 1046, 0.24, 'sine', 0.08, 0.16);
  }

  public playArtillery(): void {
    this.tone(95, 28, 0.34, 'sawtooth', 0.14, 0);
    this.tone(70, 22, 0.32, 'triangle', 0.12, 0.12);
    this.tone(180, 50, 0.15, 'square', 0.04, 0.25);
  }

  public playAirstrike(): void {
    // Jet whoosh descending + twin explosions
    this.tone(420, 140, 0.42, 'sawtooth', 0.045, 0);
    this.tone(110, 30, 0.28, 'sawtooth', 0.12, 0.24);
    this.tone(90, 26, 0.3, 'triangle', 0.11, 0.38);
  }

  public playMissileLaunch(): void {
    // Rising rocket ignition -> heavy impact detonation
    this.tone(140, 580, 0.42, 'sawtooth', 0.06, 0);
    this.tone(240, 720, 0.38, 'triangle', 0.04, 0.04);
    this.tone(82, 22, 0.55, 'sawtooth', 0.16, 0.45);
    this.tone(55, 18, 0.62, 'triangle', 0.15, 0.5);
  }

  public playNavalCannon(): void {
    this.tone(85, 28, 0.28, 'sawtooth', 0.13, 0);
    this.tone(88, 26, 0.28, 'sawtooth', 0.12, 0.16);
    this.tone(260, 90, 0.14, 'square', 0.035, 0.22);
  }

  public playIntercept(): void {
    this.tone(980, 620, 0.09, 'square', 0.05, 0);
    this.tone(1280, 740, 0.09, 'square', 0.045, 0.07);
    this.tone(180, 60, 0.18, 'triangle', 0.08, 0.14);
  }
}

export const sound = new SoundManager();
