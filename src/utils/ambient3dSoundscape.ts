// Web Audio API Ambient 3D Soundscape Manager for 3D Product Showcase Stage
// High-end, subtle acoustic micro-textures, harmonic drone & spatial panning

class Ambient3DSoundscapeManager {
  private ctx: AudioContext | null = null;
  private isEnabled: boolean = false;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private pannerNode: StereoPannerNode | null = null;
  private oscLow: OscillatorNode | null = null;
  private oscMid: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private isMuted: boolean = false;

  private initContext() {
    if (this.ctx) return;
    const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return;
    this.ctx = new AudioCtxClass();

    // Master bus
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.22, this.ctx.currentTime);

    // Stereo Panner (spatial modulation)
    if (this.ctx.createStereoPanner) {
      this.pannerNode = this.ctx.createStereoPanner();
      this.pannerNode.pan.setValueAtTime(0, this.ctx.currentTime);
    }

    // Dynamic Filter (luxury warmth - warm low-pass with subtle resonance)
    this.filterNode = this.ctx.createBiquadFilter();
    this.filterNode.type = 'lowpass';
    this.filterNode.frequency.setValueAtTime(420, this.ctx.currentTime);
    this.filterNode.Q.setValueAtTime(1.8, this.ctx.currentTime);

    // Drone Gain
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(0, this.ctx.currentTime);

    // Connect filter chain
    if (this.pannerNode) {
      this.filterNode.connect(this.pannerNode);
      this.pannerNode.connect(this.masterGain);
    } else {
      this.filterNode.connect(this.masterGain);
    }
    this.masterGain.connect(this.ctx.destination);
  }

  public async start(): Promise<boolean> {
    try {
      this.initContext();
      if (!this.ctx || !this.filterNode || !this.droneGain) return false;

      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }

      if (this.isEnabled) return true;

      const now = this.ctx.currentTime;

      // Sub drone (A1 = 55Hz, pure luxury weight)
      this.oscSub = this.ctx.createOscillator();
      this.oscSub.type = 'sine';
      this.oscSub.frequency.setValueAtTime(55, now);

      // Mid drone (E2 = 82.4Hz, fifth harmonic luxury chord)
      this.oscMid = this.ctx.createOscillator();
      this.oscMid.type = 'triangle';
      this.oscMid.frequency.setValueAtTime(82.41, now);

      // Low harmonic (A2 = 110Hz, warm texture)
      this.oscLow = this.ctx.createOscillator();
      this.oscLow.type = 'sine';
      this.oscLow.frequency.setValueAtTime(110, now);

      // LFO for slow breathing air texture (0.12 Hz)
      this.lfo = this.ctx.createOscillator();
      this.lfo.frequency.setValueAtTime(0.12, now);
      this.lfoGain = this.ctx.createGain();
      this.lfoGain.gain.setValueAtTime(60, now); // Modulates filter by +/- 60Hz
      this.lfo.connect(this.lfoGain);
      this.lfoGain.connect(this.filterNode.frequency);
      this.lfo.start();

      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.35, now);
      this.oscSub.connect(subGain);
      subGain.connect(this.droneGain);

      const midGain = this.ctx.createGain();
      midGain.gain.setValueAtTime(0.18, now);
      this.oscMid.connect(midGain);
      midGain.connect(this.droneGain);

      const lowGain = this.ctx.createGain();
      lowGain.gain.setValueAtTime(0.12, now);
      this.oscLow.connect(lowGain);
      lowGain.connect(this.droneGain);

      this.droneGain.connect(this.filterNode);

      // Smooth fade in
      this.droneGain.gain.linearRampToValueAtTime(0.7, now + 2.5);

      this.oscSub.start();
      this.oscMid.start();
      this.oscLow.start();
      this.isEnabled = true;
      return true;
    } catch (e) {
      console.warn('Web Audio Soundscape init failed:', e);
      return false;
    }
  }

  public stop(): void {
    if (!this.ctx || !this.isEnabled) return;
    const now = this.ctx.currentTime;
    if (this.droneGain) {
      this.droneGain.gain.linearRampToValueAtTime(0.001, now + 0.8);
    }
    setTimeout(() => {
      try {
        this.oscSub?.stop();
        this.oscMid?.stop();
        this.oscLow?.stop();
        this.lfo?.stop();
        this.oscSub?.disconnect();
        this.oscMid?.disconnect();
        this.oscLow?.disconnect();
        this.lfo?.disconnect();
      } catch {
        // already stopped
      }
      this.isEnabled = false;
    }, 850);
  }

  public toggleMute(): boolean {
    if (!this.masterGain || !this.ctx) return false;
    this.isMuted = !this.isMuted;
    const now = this.ctx.currentTime;
    if (this.isMuted) {
      this.masterGain.gain.linearRampToValueAtTime(0, now + 0.2);
    } else {
      this.masterGain.gain.linearRampToValueAtTime(0.22, now + 0.3);
    }
    return !this.isMuted;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public getIsEnabled(): boolean {
    return this.isEnabled;
  }

  // Modulate sound based on 3D rotation velocity and angle
  public onRotate(velocity: number, angleX: number, angleY: number): void {
    if (!this.ctx || !this.filterNode || !this.isEnabled || this.isMuted) return;
    const now = this.ctx.currentTime;

    // Pan follows rotation angle around Y axis
    if (this.pannerNode) {
      const targetPan = Math.max(-0.85, Math.min(0.85, Math.sin(angleY) * 0.7));
      this.pannerNode.pan.setTargetAtTime(targetPan, now, 0.08);
    }

    // Filter frequency opens up slightly with motion velocity
    const baseFreq = 400 + Math.abs(Math.sin(angleX)) * 180;
    const velocityBoost = Math.min(650, Math.abs(velocity) * 1200);
    const targetCutoff = Math.max(300, Math.min(1800, baseFreq + velocityBoost));
    this.filterNode.frequency.setTargetAtTime(targetCutoff, now, 0.05);
  }

  // Modulate soundscape when exploding or collapsing 3D components
  public onExplode(level: number): void {
    if (!this.ctx || !this.filterNode || !this.isEnabled || this.isMuted) return;
    const now = this.ctx.currentTime;
    // As parts explode outward, space deepens and resonance shifts
    const targetFreq = 420 + level * 520;
    const targetQ = 1.5 + level * 2.2;
    this.filterNode.frequency.setTargetAtTime(targetFreq, now, 0.15);
    this.filterNode.Q.setTargetAtTime(targetQ, now, 0.15);

    // Subtle ethereal chime on explosion shift
    if (level > 0.05) {
      this.triggerMicroChime(330 + level * 220, 0.06);
    }
  }

  // Trigger tactile acoustic micro-response for luxury material finish change
  public onMaterialChange(finish: string): void {
    if (!this.ctx || !this.isEnabled || this.isMuted) return;
    const tones: Record<string, { freq: number; dur: number; type: OscillatorType }> = {
      gold: { freq: 528, dur: 0.6, type: 'sine' },       // Solfeggio gold warmth
      onyx: { freq: 174, dur: 0.9, type: 'triangle' },   // Deep grounding luxury
      crystal: { freq: 1056, dur: 1.1, type: 'sine' },   // Crystalline clarity
      titanium: { freq: 440, dur: 0.45, type: 'triangle' } // Technical precision
    };
    const config = tones[finish] || { freq: 440, dur: 0.5, type: 'sine' };
    this.triggerMicroChime(config.freq, 0.1, config.dur, config.type);
  }

  // Trigger tactile response when changing 3D showcase model
  public onModelChange(modelName: string): void {
    if (!this.ctx || !this.isEnabled || this.isMuted) return;
    // Dual acoustic resonance
    this.triggerMicroChime(220, 0.08, 0.7, 'sine');
    setTimeout(() => {
      this.triggerMicroChime(440, 0.06, 0.5, 'sine');
    }, 80);
  }

  private triggerMicroChime(frequency: number, peakGain: number = 0.08, duration: number = 0.5, type: OscillatorType = 'sine') {
    if (!this.ctx || !this.masterGain || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + duration + 0.05);
    } catch {
      // Audio safety
    }
  }
}

export const ambient3dSoundscape = new Ambient3DSoundscapeManager();
