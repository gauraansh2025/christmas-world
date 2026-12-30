import { AudioSettings } from '../types';

/** Procedural Web Audio Engine: wind ambience, holiday chimes, snow footsteps, SUV engine, bells & chai pouring */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambGain: GainNode | null = null;

  private windFilter: BiquadFilterNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private musicTimer = 0;
  private noteIdx = 0;
  private initialized = false;

  public settings: AudioSettings = {
    master: 0.72,
    music: 0.45,
    sfx: 0.75,
    ambience: 0.52,
    muted: false,
  };

  // Gentle original winter music-box melody (Hz)
  private readonly melody = [
    523.25, 659.25, 783.99, 659.25, 698.46, 880.0, 783.99, 659.25,
    587.33, 659.25, 783.99, 523.25, 587.33, 698.46, 659.25, 523.25,
  ];

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.ambGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applySettings();
      this.setupWindAmbience();
      this.setupEngine();
      this.initialized = true;
    } catch {
      // Headless or blocked audio context — fail silently
    }
  }

  public applySettings(next?: Partial<AudioSettings>): void {
    if (next) this.settings = { ...this.settings, ...next };
    if (!this.masterGain || !this.musicGain || !this.sfxGain || !this.ambGain) return;
    this.masterGain.gain.value = this.settings.muted ? 0 : this.settings.master;
    this.musicGain.gain.value = this.settings.music;
    this.sfxGain.gain.value = this.settings.sfx;
    this.ambGain.gain.value = this.settings.ambience;
  }

  private setupWindAmbience(): void {
    if (!this.ctx || !this.ambGain) return;
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 380;
    this.windFilter.Q.value = 0.85;

    const g = this.ctx.createGain();
    g.gain.value = 0.24;

    src.connect(this.windFilter);
    this.windFilter.connect(g);
    g.connect(this.ambGain);
    src.start();
  }

  private setupEngine(): void {
    if (!this.ctx || !this.sfxGain) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 54;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(lp);
    lp.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);
    this.engineOsc.start();
  }

  public update(dt: number, windSpeed: number, inVehicle: boolean, suvSpeed: number, nearMusicZone: boolean): void {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.windFilter) {
      this.windFilter.frequency.setTargetAtTime(280 + windSpeed * 65, now, 0.25);
    }

    if (this.engineOsc && this.engineGain) {
      const targetFreq = inVehicle ? 52 + Math.abs(suvSpeed) * 4.8 : 48;
      const targetVol = inVehicle ? 0.08 + Math.min(0.14, Math.abs(suvSpeed) * 0.008) : 0;
      this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
      this.engineGain.gain.setTargetAtTime(targetVol, now, 0.12);
    }

    // Gentle Christmas music-box notes in Town Square & Market
    if (nearMusicZone) {
      this.musicTimer += dt;
      if (this.musicTimer >= 0.72) {
        this.musicTimer = 0;
        this.playChime(this.melody[this.noteIdx % this.melody.length], 0.14, 1.3);
        this.noteIdx++;
      }
    }
  }

  private playChime(freq: number, vol = 0.15, dur = 1.1): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  public playSnowFootstep(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.11);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1150 + Math.random() * 450;
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.value = 0.18;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  public playBells(): void {
    if (!this.ctx || !this.sfxGain) return;
    [1318.5, 1567.98, 1760.0].forEach((f, idx) => {
      setTimeout(() => this.playChime(f, 0.22, 0.9), idx * 95);
    });
  }

  public playChaiPour(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 1.8);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.4;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.linearRampToValueAtTime(1450, now + 1.6);
    filter.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.value = 0.25;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  public speakLine(text: string, pitch = 1.0, rate = 0.96): void {
    if (this.settings.muted || this.settings.master < 0.05) return;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.pitch = pitch;
        u.rate = rate;
        u.volume = Math.min(1, this.settings.master * this.settings.sfx);
        window.speechSynthesis.speak(u);
      }
    } catch {
      // Optional TTS unavailable
    }
  }
}
