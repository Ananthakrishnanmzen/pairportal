class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    delaySec = 0,
    gainPeak = 0.08,
    type: OscillatorType = 'sine'
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Ignore audio errors if blocked by autoplay policy
    }
  }

  public playPeerJoined(): void {
    this.playTone(587.33, 0.14, 0, 0.05); // D5
    this.playTone(880.0, 0.18, 0.07, 0.05); // A5
  }

  public playIncomingTransfer(): void {
    this.playTone(523.25, 0.16, 0, 0.07); // C5
    this.playTone(659.25, 0.16, 0.1, 0.07); // E5
    this.playTone(783.99, 0.24, 0.2, 0.07); // G5
  }

  public playTransferComplete(): void {
    this.playTone(659.25, 0.14, 0, 0.07); // E5
    this.playTone(783.99, 0.14, 0.08, 0.07); // G5
    this.playTone(1046.5, 0.28, 0.16, 0.08); // C6
  }
}

export const soundEngine = new SoundEngine();
