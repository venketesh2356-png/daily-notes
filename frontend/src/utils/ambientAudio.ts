export type AmbientChannel = 'rain' | 'brown' | 'binaural' | 'cafe';

export interface AmbientAudioState {
  playing: boolean;
  presetName: string | null;
  volumes: Record<AmbientChannel, number>;
}

const STORAGE_KEY = 'daily-notes-ambient-volumes';

const DEFAULT_VOLUMES: Record<AmbientChannel, number> = {
  rain: 0.45,
  brown: 0.25,
  binaural: 0.0,
  cafe: 0.0,
};

function loadInitialVolumes(): Record<AmbientChannel, number> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VOLUMES };
    const parsed = JSON.parse(raw) as Partial<Record<AmbientChannel, number>>;
    return {
      rain: typeof parsed.rain === 'number' ? parsed.rain : DEFAULT_VOLUMES.rain,
      brown: typeof parsed.brown === 'number' ? parsed.brown : DEFAULT_VOLUMES.brown,
      binaural:
        typeof parsed.binaural === 'number'
          ? parsed.binaural
          : DEFAULT_VOLUMES.binaural,
      cafe: typeof parsed.cafe === 'number' ? parsed.cafe : DEFAULT_VOLUMES.cafe,
    };
  } catch {
    return { ...DEFAULT_VOLUMES };
  }
}

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private channelGains: Record<AmbientChannel, GainNode | null> = {
    rain: null,
    brown: null,
    binaural: null,
    cafe: null,
  };
  private started = false;
  private playing = false;
  private presetName: string | null = null;
  private volumes: Record<AmbientChannel, number> = loadInitialVolumes();
  private listeners = new Set<() => void>();

  private notify() {
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): AmbientAudioState => ({
    playing: this.playing,
    presetName: this.presetName,
    volumes: { ...this.volumes },
  });

  private ensureGraph() {
    if (this.started && this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    // Build shared 3-second noise buffer
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 3;
    const whiteBuf = ctx.createBuffer(1, len, sampleRate);
    const whiteData = whiteBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }

    const brownBuf = ctx.createBuffer(1, len, sampleRate);
    const brownData = brownBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * w) / 1.02;
      brownData[i] = lastOut * 3.2;
    }

    // 1. Rain (bandpass + high-shelf white noise)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = whiteBuf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1200;
    rainFilter.Q.value = 0.55;
    const rainGain = ctx.createGain();
    rainGain.gain.value = this.volumes.rain * 0.35;
    rainSrc.connect(rainFilter).connect(rainGain).connect(master);
    rainSrc.start();

    // 2. Warm Brown Noise (deep lowpass)
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = brownBuf;
    brownSrc.loop = true;
    const brownFilter = ctx.createBiquadFilter();
    brownFilter.type = 'lowpass';
    brownFilter.frequency.value = 380;
    const brownGain = ctx.createGain();
    brownGain.gain.value = this.volumes.brown * 0.7;
    brownSrc.connect(brownFilter).connect(brownGain).connect(master);
    brownSrc.start();

    // 3. Binaural Alpha Focus Drone (200Hz L / 210Hz R for 10Hz alpha beat)
    const oscL = ctx.createOscillator();
    const oscR = ctx.createOscillator();
    oscL.type = 'sine';
    oscR.type = 'sine';
    oscL.frequency.value = 196;
    oscR.frequency.value = 206;
    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    panL.pan.value = -0.7;
    panR.pan.value = 0.7;
    const binGain = ctx.createGain();
    binGain.gain.value = this.volumes.binaural * 0.14;
    oscL.connect(panL).connect(binGain);
    oscR.connect(panR).connect(binGain);
    binGain.connect(master);
    oscL.start();
    oscR.start();

    // 4. Cozy Cafe Murmur (modulated warm bandpass)
    const cafeSrc = ctx.createBufferSource();
    cafeSrc.buffer = brownBuf;
    cafeSrc.loop = true;
    const cafeFilter = ctx.createBiquadFilter();
    cafeFilter.type = 'bandpass';
    cafeFilter.frequency.value = 540;
    cafeFilter.Q.value = 1.2;
    const cafeGain = ctx.createGain();
    cafeGain.gain.value = this.volumes.cafe * 0.55;
    cafeSrc.connect(cafeFilter).connect(cafeGain).connect(master);
    cafeSrc.start();

    this.ctx = ctx;
    this.masterGain = master;
    this.channelGains = {
      rain: rainGain,
      brown: brownGain,
      binaural: binGain,
      cafe: cafeGain,
    };
    this.started = true;
  }

  private applyChannelGain(ch: AmbientChannel) {
    const node = this.channelGains[ch];
    if (!node || !this.ctx) return;
    const scale = ch === 'rain' ? 0.35 : ch === 'brown' ? 0.7 : ch === 'binaural' ? 0.14 : 0.55;
    node.gain.setTargetAtTime(this.volumes[ch] * scale, this.ctx.currentTime, 0.08);
  }

  setPlaying(nextPlaying: boolean) {
    if (nextPlaying) {
      this.ensureGraph();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.12);
      }
    } else if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.1);
    }
    this.playing = nextPlaying;
    this.notify();
  }

  toggle() {
    this.setPlaying(!this.playing);
  }

  setChannelVolume(channel: AmbientChannel, value: number) {
    const clamped = Math.max(0, Math.min(1, value));
    this.volumes = { ...this.volumes, [channel]: clamped };
    this.presetName = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.volumes));
    } catch {
      // ignore storage errors
    }
    this.applyChannelGain(channel);
    this.notify();
  }

  applyPreset(preset: 'deep-work' | 'rainy-cafe' | 'zen-focus' | 'quiet-rain') {
    const map: Record<typeof preset, { label: string; volumes: Record<AmbientChannel, number> }> = {
      'deep-work': {
        label: 'Deep Coding',
        volumes: { rain: 0.3, brown: 0.65, binaural: 0.35, cafe: 0.0 },
      },
      'rainy-cafe': {
        label: 'Rainy Cafe',
        volumes: { rain: 0.55, brown: 0.15, binaural: 0.0, cafe: 0.55 },
      },
      'zen-focus': {
        label: 'Zen Drone',
        volumes: { rain: 0.15, brown: 0.35, binaural: 0.6, cafe: 0.0 },
      },
      'quiet-rain': {
        label: 'Soft Rain',
        volumes: { rain: 0.7, brown: 0.2, binaural: 0.0, cafe: 0.0 },
      },
    };

    const chosen = map[preset];
    this.volumes = { ...chosen.volumes };
    this.presetName = chosen.label;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.volumes));
    } catch {
      // ignore storage errors
    }
    if (this.started) {
      (['rain', 'brown', 'binaural', 'cafe'] as AmbientChannel[]).forEach((ch) =>
        this.applyChannelGain(ch)
      );
    }
    this.setPlaying(true);
  }
}

export const ambientAudio = new AmbientAudioEngine();
