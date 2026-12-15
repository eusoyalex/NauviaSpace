// Lightweight Web Audio API ambient sound synthesizer (zero external network assets)

export type AmbientSoundMode = "none" | "rain" | "cafe" | "white";

export class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private lfoNode: OscillatorNode | null = null;
  private currentMode: AmbientSoundMode = "none";

  public start(mode: AmbientSoundMode, volume = 0.35) {
    this.stop();
    if (mode === "none") return;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const sampleRate = ctx.sampleRate;
      const length = sampleRate * 4; // 4-second seamless noise buffer
      const buffer = ctx.createBuffer(2, length, sampleRate);

      for (let channel = 0; channel < 2; channel++) {
        const output = buffer.getChannelData(channel);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        let lastOut = 0;

        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          if (mode === "rain") {
            // Pink noise foundation for gentle steady rain
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
            b6 = white * 0.115926;
          } else if (mode === "cafe") {
            // Warm brown noise for cozy cafe murmur feel
            lastOut = (lastOut + 0.02 * white) / 1.02;
            output[i] = lastOut * 2.4;
          } else {
            // Soft focus white noise
            output[i] = white * 0.22;
          }
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      const masterGain = ctx.createGain();

      if (mode === "rain") {
        filter.type = "bandpass";
        filter.frequency.value = 1150;
        filter.Q.value = 0.65;

        // Subtle organic rain swell via very slow LFO
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = 0.14;
        lfoGain.gain.value = 180;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
        this.lfoNode = lfo;
      } else if (mode === "cafe") {
        filter.type = "lowpass";
        filter.frequency.value = 420;
        filter.Q.value = 0.9;
      } else {
        filter.type = "lowpass";
        filter.frequency.value = 2600;
        filter.Q.value = 0.5;
      }

      const safeVol = Math.max(0.01, Math.min(1, volume)) * 0.45;
      masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
      masterGain.gain.exponentialRampToValueAtTime(safeVol, ctx.currentTime + 0.5);

      source.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(ctx.destination);
      source.start();

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.sourceNode = source;
      this.currentMode = mode;
    } catch {
      this.stop();
    }
  }

  public setVolume(volume: number) {
    if (!this.ctx || !this.masterGain || this.currentMode === "none") return;
    try {
      const safeVol = Math.max(0.005, Math.min(1, volume)) * 0.45;
      this.masterGain.gain.setTargetAtTime(safeVol, this.ctx.currentTime, 0.08);
    } catch {
      // Ignore
    }
  }

  public stop() {
    try {
      if (this.lfoNode) {
        this.lfoNode.stop();
        this.lfoNode.disconnect();
      }
      if (this.sourceNode) {
        this.sourceNode.stop();
        this.sourceNode.disconnect();
      }
      if (this.ctx) {
        void this.ctx.close();
      }
    } catch {
      // Ignore cleanup errors
    } finally {
      this.lfoNode = null;
      this.sourceNode = null;
      this.masterGain = null;
      this.ctx = null;
      this.currentMode = "none";
    }
  }
}
