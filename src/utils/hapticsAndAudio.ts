/**
 * Luxury Acoustic Synthesizer & Tactile Haptic Feedback Utility
 * Uses Web Audio API for zero-latency procedural luxury chimes and Navigator.vibrate for tactile mobile feedback.
 */

export type LuxurySoundType =
  | 'tap'
  | 'whoosh'
  | 'chime'
  | 'register'
  | 'laser'
  | 'heartbeat'
  | 'alert';

class LuxuryFeedbackController {
  private audioCtx: AudioContext | null = null;

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /**
   * Synthesize bespoke luxury audio chimes via Web Audio oscillators
   */
  public playSound(type: LuxurySoundType = 'tap', volumeMultiplier: number = 1.0): void {
    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.connect(ctx.destination);

      if (type === 'tap') {
        // High-end ceramic micro-click
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1400, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.04);

        masterGain.gain.setValueAtTime(0.04 * volumeMultiplier, now);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

        osc.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.04);
      } else if (type === 'whoosh') {
        // Smooth luxury velocity sweep on tab/screen switch
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.08);

        masterGain.gain.setValueAtTime(0.03 * volumeMultiplier, now);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

        osc.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.08);
      } else if (type === 'chime') {
        // Dual harmonic Swiss bell chime (1760Hz + 2640Hz)
        [1760, 2640].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.05);

          gain.gain.setValueAtTime(0.06 * volumeMultiplier, now + idx * 0.05);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(now + idx * 0.05);
          osc.stop(now + 0.35);
        });
      } else if (type === 'register') {
        // Cash register settlement chime (A5 + C#6 + E6 chord)
        [880, 1108.7, 1318.5, 1760].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.03);

          gain.gain.setValueAtTime(0.05 * volumeMultiplier, now + idx * 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(now + idx * 0.03);
          osc.stop(now + 0.45);
        });
      } else if (type === 'laser') {
        // Optical scanner pulse
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(2400, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.12);

        masterGain.gain.setValueAtTime(0.04 * volumeMultiplier, now);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

        osc.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (type === 'heartbeat') {
        // Biometric / sentiment low frequency thud
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(75, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.15);

        masterGain.gain.setValueAtTime(0.08 * volumeMultiplier, now);
        masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

        osc.connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === 'alert') {
        // Dual descending warning tone
        [620, 440].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.1);

          gain.gain.setValueAtTime(0.05 * volumeMultiplier, now + idx * 0.1);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(now + idx * 0.1);
          osc.stop(now + 0.28);
        });
      }
    } catch (e) {
      // AudioContext policy suppression gracefully handled
    }
  }

  /**
   * Trigger mobile haptic vibration
   */
  public triggerHaptic(pattern: 'light' | 'medium' | 'success' | 'alert' = 'light'): void {
    if (typeof window === 'undefined' || !window.navigator || !window.navigator.vibrate) {
      return;
    }
    try {
      if (pattern === 'light') {
        window.navigator.vibrate(10);
      } else if (pattern === 'medium') {
        window.navigator.vibrate(25);
      } else if (pattern === 'success') {
        window.navigator.vibrate([15, 30, 20]);
      } else if (pattern === 'alert') {
        window.navigator.vibrate([30, 25, 45]);
      }
    } catch (e) {
      // Ignore vibration error
    }
  }

  /**
   * Combined sound + haptic feedback
   */
  public feedback(
    soundType: LuxurySoundType = 'tap',
    hapticType: 'light' | 'medium' | 'success' | 'alert' = 'light'
  ): void {
    this.playSound(soundType);
    this.triggerHaptic(hapticType);
  }
}

export const luxuryFeedback = new LuxuryFeedbackController();

/**
 * 3D Card Tilt Hook for dynamic mouse/touch depth interaction
 */
export function calculate3dCardTransform(
  e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>,
  maxTiltDeg: number = 8
): { transform: string; shadow: string } {
  const target = e.currentTarget;
  const rect = target.getBoundingClientRect();

  let clientX = 0;
  let clientY = 0;

  if ('touches' in e && e.touches.length > 0) {
    clientX = e.touches[0].clientX;
    clientY = e.touches[0].clientY;
  } else if ('clientX' in e) {
    clientX = (e as React.MouseEvent).clientX;
    clientY = (e as React.MouseEvent).clientY;
  }

  const x = clientX - rect.left;
  const y = clientY - rect.top;

  const centerX = rect.width / 2;
  const centerY = rect.height / 2;

  const rotateX = ((y - centerY) / centerY) * -maxTiltDeg;
  const rotateY = ((x - centerX) / centerX) * maxTiltDeg;

  return {
    transform: `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(1.015, 1.015, 1.015)`,
    shadow: `${-rotateY.toFixed(1)}px ${rotateX.toFixed(1)}px 25px rgba(217, 119, 6, 0.15)`,
  };
}
