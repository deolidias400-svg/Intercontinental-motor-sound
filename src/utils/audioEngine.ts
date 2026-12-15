// Web Audio API engine for Intercontinental Motor Sound Cockpit

class AudioEngine {
  private ctx: AudioContext | null = null;
  private audio: HTMLAudioElement | null = null;
  private fallbackAudio: HTMLAudioElement | null = null;
  private activeMode: 'webaudio' | 'direct' = 'webaudio';
  private source: MediaElementAudioSourceNode | null = null;
  private subBassFilter: BiquadFilterNode | null = null;
  private lowFilter: BiquadFilterNode | null = null;
  private midFilter: BiquadFilterNode | null = null;
  private presenceFilter: BiquadFilterNode | null = null;
  private highFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private dryGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbWetGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;
  private timeDomainArray: Uint8Array<ArrayBuffer> | null = null;
  private isInitialized = false;
  private currentEqTilt = { low: 0, mid: 0, high: 0, reverb: 0 };
  private pureStreamMode = false;
  private isStreamSupposedToPlay = false;
  private stallTimerId: number | null = null;
  private lastStreamUrl = '';
  private lastRawStreamUrl = '';
  private currentSinkId = '';
  private currentVolume = 0.8;
  private backendAvailable: boolean | null = null;
  private backendProbePromise: Promise<boolean> | null = null;
  private prewarmedUrl = '';

  private createStadiumImpulse(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const duration = 1.55;
    const length = Math.floor(sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        // Early stadium slapback reflections + smooth exponential decay
        const earlyBoost =
          (Math.abs(t - 0.045) < 0.004 || Math.abs(t - 0.092) < 0.004 || Math.abs(t - 0.145) < 0.005)
            ? 1.55
            : 1.0;
        const env = Math.pow(1 - i / length, 2.6) * earlyBoost;
        const white = (Math.random() * 2 - 1) * env;
        // Gentle lowpass damping so stadium air sounds rich and natural
        lp = lp * 0.68 + white * 0.32;
        data[i] = lp * (ch === 0 ? 0.85 : 0.88);
      }
    }
    return impulse;
  }

  private clearStallWatchdog() {
    if (this.stallTimerId !== null) {
      window.clearTimeout(this.stallTimerId);
      this.stallTimerId = null;
    }
  }

  public getBackendAvailable(): boolean | null {
    return this.backendAvailable;
  }

  public async probeBackend(): Promise<boolean> {
    if (this.backendAvailable !== null) return this.backendAvailable;
    if (this.backendProbePromise) return this.backendProbePromise;

    this.backendProbePromise = (async () => {
      try {
        const ctrl = new AbortController();
        const timer = window.setTimeout(() => ctrl.abort(), 900);
        const res = await fetch('/api/health', { signal: ctrl.signal });
        window.clearTimeout(timer);
        const ct = res.headers.get('content-type') || '';
        this.backendAvailable = res.ok && ct.includes('application/json');
      } catch {
        this.backendAvailable = false;
      } finally {
        this.backendProbePromise = null;
      }
      return Boolean(this.backendAvailable);
    })();

    return this.backendProbePromise;
  }

  private resolvePlayableUrl(rawUrl: string): string {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return '';
    if (
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('/') ||
      (typeof window !== 'undefined' && trimmed.startsWith(window.location.origin))
    ) {
      return trimmed;
    }
    if (this.backendAvailable === false) {
      return trimmed;
    }
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'stream.zeno.fm' ||
        host.endsWith('.zeno.fm') ||
        host.endsWith('.surfernetwork.com')
      ) {
        return `/api/stream/audio?url=${encodeURIComponent(trimmed)}`;
      }
    } catch {
      // Keep original URL if unparseable
    }
    return trimmed;
  }

  private scheduleStallRecovery() {
    this.clearStallWatchdog();
    if (!this.isStreamSupposedToPlay || this.activeMode !== 'webaudio' || !this.audio) return;
    this.stallTimerId = window.setTimeout(() => {
      if (
        !this.audio ||
        !this.isStreamSupposedToPlay ||
        this.activeMode !== 'webaudio' ||
        this.audio.paused ||
        this.audio.readyState >= 3
      ) {
        return;
      }
      const src = this.lastStreamUrl || this.audio.src;
      if (!src || src.startsWith('blob:')) return;
      try {
        const sep = src.includes('?') ? '&' : '?';
        const cleaned = src.replace(/[&?]_t=\d+/g, '');
        const refreshed = `${cleaned}${sep}_t=${Date.now()}`;
        this.audio.src = refreshed;
        this.audio.load();
        this.audio.play().catch(() => {});
      } catch {
        // Ignore transient recovery failure
      }
    }, 6500);
  }

  public init() {
    if (this.isInitialized && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    // 'playback' buffer prevents crackling/skipping under 60fps Canvas & UI load
    this.ctx = new AudioContextClass({ latencyHint: 'playback' });

    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'none';

    this.fallbackAudio = new Audio();
    this.fallbackAudio.preload = 'none';
    this.fallbackAudio.volume = this.currentVolume;

    this.audio.addEventListener('playing', () => {
      this.activeMode = 'webaudio';
      this.isStreamSupposedToPlay = true;
      this.clearStallWatchdog();
    });
    this.audio.addEventListener('pause', () => {
      if (this.activeMode === 'webaudio') {
        this.isStreamSupposedToPlay = false;
        this.clearStallWatchdog();
      }
    });
    this.audio.addEventListener('waiting', () => {
      this.scheduleStallRecovery();
    });
    this.audio.addEventListener('stalled', () => {
      this.scheduleStallRecovery();
    });

    this.fallbackAudio.addEventListener('playing', () => {
      this.activeMode = 'direct';
      this.isStreamSupposedToPlay = true;
      this.clearStallWatchdog();
    });
    this.fallbackAudio.addEventListener('pause', () => {
      if (this.activeMode === 'direct') {
        this.isStreamSupposedToPlay = false;
      }
    });

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    // Smooth 60fps analyzer response without heavy CPU jitter
    this.analyser.smoothingTimeConstant = 0.24;
    this.analyser.minDecibels = -88;
    this.analyser.maxDecibels = -10;
    this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeDomainArray = new Uint8Array(this.analyser.frequencyBinCount);

    this.subBassFilter = this.ctx.createBiquadFilter();
    this.subBassFilter.type = 'lowshelf';
    this.subBassFilter.frequency.value = 85;
    this.subBassFilter.gain.value = 0;

    this.lowFilter = this.ctx.createBiquadFilter();
    this.lowFilter.type = 'lowshelf';
    this.lowFilter.frequency.value = 250;
    this.lowFilter.gain.value = 0;

    this.midFilter = this.ctx.createBiquadFilter();
    this.midFilter.type = 'peaking';
    this.midFilter.frequency.value = 1050;
    this.midFilter.Q.value = 1.05;
    this.midFilter.gain.value = 0;

    this.presenceFilter = this.ctx.createBiquadFilter();
    this.presenceFilter.type = 'peaking';
    this.presenceFilter.frequency.value = 3100;
    this.presenceFilter.Q.value = 1.2;
    this.presenceFilter.gain.value = 0;

    this.highFilter = this.ctx.createBiquadFilter();
    this.highFilter.type = 'highshelf';
    this.highFilter.frequency.value = 6500;
    this.highFilter.gain.value = 0;

    // Post-sum master soft limiter prevents EQ/Reverb/Nitro digital clipping & crackling
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -9;
    this.compressor.knee.value = 16;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.2;

    this.dryGain = this.ctx.createGain();
    this.dryGain.gain.value = 1.0;

    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = this.createStadiumImpulse(this.ctx);

    this.reverbWetGain = this.ctx.createGain();
    this.reverbWetGain.gain.value = 0.0;

    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.value = 1.0;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.8;

    this.source = this.ctx.createMediaElementSource(this.audio);

    // 5-Band EQ -> Dry/Reverb Sum -> Nitro -> Brickwall Limiter -> Master -> Analyser -> Out
    this.source.connect(this.subBassFilter);
    this.subBassFilter.connect(this.lowFilter);
    this.lowFilter.connect(this.midFilter);
    this.midFilter.connect(this.presenceFilter);
    this.presenceFilter.connect(this.highFilter);

    // Dry path
    this.highFilter.connect(this.dryGain);
    this.dryGain.connect(this.nitroGain);

    // Parallel Stadium Reverb path
    this.highFilter.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbWetGain);
    this.reverbWetGain.connect(this.nitroGain);

    // Limiter sits AFTER summing dry + wet + nitro so audio never clips
    this.nitroGain.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    this.isInitialized = true;
  }

  public setStreamSource(url: string) {
    if (!this.isInitialized) this.init();
    this.lastRawStreamUrl = url;
    const resolved = this.resolvePlayableUrl(url);
    this.lastStreamUrl = resolved;
    if (this.audio && resolved) {
      this.audio.src = resolved;
    }
  }

  public async startPlayback(rawUrl?: string): Promise<{ ok: boolean; mode: 'webaudio' | 'direct'; error?: string }> {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await Promise.race([
          this.ctx.resume(),
          new Promise<void>((resolve) => window.setTimeout(resolve, 250)),
        ]);
      } catch {
        // Ignore resume notice
      }
    }

    if (this.fallbackAudio && !this.fallbackAudio.paused) {
      this.fallbackAudio.pause();
    }

    const effectiveRaw = rawUrl || this.lastRawStreamUrl || this.lastStreamUrl;
    if (rawUrl) {
      this.lastRawStreamUrl = rawUrl;
    }

    const isLocalBlob =
      effectiveRaw.startsWith('blob:') ||
      effectiveRaw.startsWith('data:') ||
      effectiveRaw.startsWith('/');

    if (!isLocalBlob) {
      await this.probeBackend();
    }

    const resolved = this.resolvePlayableUrl(effectiveRaw);
    if (!resolved || !this.audio) {
      return { ok: false, mode: 'webaudio', error: 'Nenhuma fonte de áudio configurada.' };
    }

    // On static deployments (e.g. GitHub Pages without Express backend), skip proxy immediately and play direct stream
    if (!isLocalBlob && this.backendAvailable === false && this.fallbackAudio && effectiveRaw) {
      try {
        this.isStreamSupposedToPlay = true;
        this.fallbackAudio.src = effectiveRaw;
        this.fallbackAudio.volume = this.currentVolume;
        this.fallbackAudio.muted = false;
        this.fallbackAudio.load();
        await this.fallbackAudio.play();
        this.activeMode = 'direct';
        return { ok: true, mode: 'direct' };
      } catch (directErr: any) {
        this.isStreamSupposedToPlay = false;
        return {
          ok: false,
          mode: 'direct',
          error: directErr?.message || 'Falha ao iniciar o stream direto.',
        };
      }
    }

    this.lastStreamUrl = resolved;
    this.isStreamSupposedToPlay = true;

    const currentAttr = this.audio.getAttribute('src') || '';
    if (currentAttr !== resolved || this.audio.error) {
      this.audio.src = resolved;
      this.audio.load();
    }
    this.audio.muted = false;

    const playWithTimeout = (el: HTMLAudioElement, ms: number) =>
      Promise.race([
        el.play().then(() => true as const),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error('Audio start timeout')), ms)
        ),
      ]);

    try {
      await playWithTimeout(this.audio, 3200);
      this.activeMode = 'webaudio';
      return { ok: true, mode: 'webaudio' };
    } catch (primaryErr: any) {
      // Cancel pending primary buffer if falling back
      try {
        this.audio.pause();
      } catch {}

      // Direct non-CORS <audio> fallback guarantees fast playback even if WebAudio proxy stalls
      if (this.fallbackAudio && effectiveRaw) {
        try {
          this.fallbackAudio.src = effectiveRaw;
          this.fallbackAudio.volume = this.currentVolume;
          this.fallbackAudio.muted = false;
          this.fallbackAudio.load();
          await this.fallbackAudio.play();
          this.activeMode = 'direct';
          return { ok: true, mode: 'direct' };
        } catch (fallbackErr: any) {
          this.isStreamSupposedToPlay = false;
          return {
            ok: false,
            mode: 'direct',
            error: fallbackErr?.message || primaryErr?.message || 'Falha ao iniciar o stream.',
          };
        }
      }

      this.isStreamSupposedToPlay = false;
      return {
        ok: false,
        mode: 'webaudio',
        error: primaryErr?.message || 'Falha ao iniciar a reprodução.',
      };
    }
  }

  public stopPlayback() {
    this.isStreamSupposedToPlay = false;
    this.clearStallWatchdog();
    if (this.audio && !this.audio.paused) {
      this.audio.pause();
    }
    if (this.fallbackAudio && !this.fallbackAudio.paused) {
      this.fallbackAudio.pause();
    }
  }

  public setPlaybackIntent(playing: boolean) {
    this.isStreamSupposedToPlay = playing;
    if (!playing) {
      this.clearStallWatchdog();
    }
  }

  public setPureStreamMode(enabled: boolean) {
    this.pureStreamMode = enabled;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (enabled) {
      // Bypass EQ/reverb boosts for zero-overhead clean studio pass-through
      this.subBassFilter?.gain.setTargetAtTime(0, t, 0.05);
      this.lowFilter?.gain.setTargetAtTime(0, t, 0.05);
      this.midFilter?.gain.setTargetAtTime(0, t, 0.05);
      this.presenceFilter?.gain.setTargetAtTime(0, t, 0.05);
      this.highFilter?.gain.setTargetAtTime(0, t, 0.05);
      this.dryGain?.gain.setTargetAtTime(1.0, t, 0.05);
      this.reverbWetGain?.gain.setTargetAtTime(0, t, 0.05);
    }
  }

  public isPureStreamMode(): boolean {
    return this.pureStreamMode;
  }

  public async setAudioOutputDevice(deviceId: string): Promise<boolean> {
    if (!this.isInitialized) this.init();
    this.currentSinkId = deviceId;
    let applied = false;
    try {
      const ctxAny = this.ctx as any;
      if (ctxAny && typeof ctxAny.setSinkId === 'function') {
        await ctxAny.setSinkId(deviceId);
        applied = true;
      }
    } catch (err) {
      console.warn('AudioContext setSinkId warning:', err);
    }
    try {
      const audioAny = this.audio as any;
      if (audioAny && typeof audioAny.setSinkId === 'function') {
        await audioAny.setSinkId(deviceId);
        applied = true;
      }
    } catch (err) {
      console.warn('HTMLAudioElement setSinkId warning:', err);
    }
    try {
      const fbAny = this.fallbackAudio as any;
      if (fbAny && typeof fbAny.setSinkId === 'function') {
        await fbAny.setSinkId(deviceId);
        applied = true;
      }
    } catch {
      // Ignore fallback setSinkId warning
    }
    return applied;
  }

  public getCurrentSinkId(): string {
    return this.currentSinkId;
  }

  // Probes backend capability and warms the server ring-buffer so clicking Ignition starts audio in <300ms
  public warmUp(streamUrl?: string) {
    try {
      if (streamUrl) {
        this.lastRawStreamUrl = streamUrl;
        this.lastStreamUrl = this.resolvePlayableUrl(streamUrl);
      }
      if (!this.isInitialized) {
        this.init();
      }
      this.probeBackend().then((hasBackend) => {
        if (hasBackend && streamUrl && !streamUrl.startsWith('blob:') && this.prewarmedUrl !== streamUrl) {
          this.prewarmedUrl = streamUrl;
          fetch(`/api/stream/prewarm?url=${encodeURIComponent(streamUrl)}`).catch(() => {});
        }
      });
    } catch (e) {
      console.warn('Warmup notice:', e);
    }
  }

  public getAudioElement() {
    return this.activeMode === 'direct' && this.fallbackAudio ? this.fallbackAudio : this.audio;
  }

  public getCurrentTime(): number {
    return this.audio ? this.audio.currentTime || 0 : 0;
  }

  public getDuration(): number {
    if (this.audio && !isNaN(this.audio.duration) && isFinite(this.audio.duration) && this.audio.duration > 0) {
      return this.audio.duration;
    }
    return 0;
  }

  public seek(seconds: number) {
    if (this.audio && !isNaN(seconds) && isFinite(seconds)) {
      this.audio.currentTime = Math.max(0, seconds);
    }
  }

  public getContext() {
    return this.ctx;
  }

  public getAnalyser() {
    return this.analyser;
  }

  private emptyUint8 = new Uint8Array(0);
  private spectrumWorkBuffer = new Float32Array(128);

  public getFrequencyData(): Uint8Array {
    if (!this.analyser || !this.dataArray) return this.emptyUint8;
    this.analyser.getByteFrequencyData(this.dataArray);
    return this.dataArray;
  }

  public getTimeDomainData(): Uint8Array {
    if (!this.analyser || !this.timeDomainArray) return this.emptyUint8;
    this.analyser.getByteTimeDomainData(this.timeDomainArray);
    return this.timeDomainArray;
  }

  /**
   * Returns 0..1 normalized spectrum bands at 60fps without heap allocations.
   * Uses live Web Audio FFT whenever CORS/local source yields non-zero signal,
   * and seamlessly falls back to a BPM-locked multi-harmonic model if a remote
   * radio stream blocks FFT pixel/byte inspection via CORS.
   */
  public getSpectrumBands(
    outBands: Float32Array,
    bandCount: number,
    isPlaying: boolean,
    bpm: number = 128,
    isNitro: boolean = false,
    volume: number = 80
  ): boolean {
    if (!isPlaying) {
      for (let i = 0; i < bandCount; i++) outBands[i] *= 0.82;
      return false;
    }

    const freqData = this.getFrequencyData();
    let maxEnergy = 0;
    const len = freqData.length;
    if (len > 0) {
      // Sample across spectrum to detect real signal quickly
      for (let i = 0; i < len; i += 4) {
        if (freqData[i] > maxEnergy) maxEnergy = freqData[i];
      }
    }

    if (maxEnergy > 2 && len > 0) {
      // Real Web Audio FFT path with logarithmic frequency mapping
      const usableBins = Math.floor(len * 0.68);
      for (let i = 0; i < bandCount; i++) {
        const t0 = i / bandCount;
        const t1 = (i + 1) / bandCount;
        const startBin = Math.floor(Math.pow(t0, 1.85) * usableBins);
        const endBin = Math.max(startBin + 1, Math.floor(Math.pow(t1, 1.85) * usableBins));
        let sum = 0;
        let peak = 0;
        let count = 0;
        for (let b = startBin; b < endBin && b < len; b++) {
          const v = freqData[b];
          sum += v;
          if (v > peak) peak = v;
          count++;
        }
        const avg = count > 0 ? (sum / count) * 0.55 + peak * 0.45 : 0;
        const tilt = i < bandCount * 0.25 ? 1.12 : i > bandCount * 0.72 ? 1.18 : 1.04;
        const target = Math.min(1, (avg / 255) * tilt * (isNitro ? 1.18 : 1.0));
        // Instant attack, crisp fast decay
        outBands[i] = target > outBands[i] ? target : outBands[i] * 0.78 + target * 0.22;
      }
      return true;
    }

    // BPM-locked organic spectral synthesis when remote stream blocks CORS FFT
    const now = performance.now() * 0.001;
    const beatHz = Math.max(1.2, bpm / 60);
    const beatPhase = (now * beatHz) % 1;
    const kickEnv = Math.exp(-beatPhase * 6.5);
    const snarePhase = ((now * beatHz * 0.5 + 0.5) % 1);
    const snareEnv = Math.exp(-snarePhase * 8.0);
    const hihatEnv = Math.exp(-((now * beatHz * 2) % 1) * 11.0);
    const volScale = Math.max(0.25, Math.min(1.15, (volume / 100) * (isNitro ? 1.22 : 1.0)));

    for (let i = 0; i < bandCount; i++) {
      const ratio = i / Math.max(1, bandCount - 1);
      const subWeight = Math.exp(-Math.pow(ratio / 0.22, 2));
      const midWeight = Math.exp(-Math.pow((ratio - 0.45) / 0.24, 2));
      const highWeight = Math.exp(-Math.pow((ratio - 0.85) / 0.25, 2));

      const lowEqFactor = Math.max(0.45, 1 + this.currentEqTilt.low * 0.045);
      const midEqFactor = Math.max(0.55, 1 + this.currentEqTilt.mid * 0.045);
      const highEqFactor = Math.max(0.45, 1 + this.currentEqTilt.high * 0.045);

      const harmonicRipple =
        0.5 +
        0.3 * Math.sin(now * 9.5 + i * 0.65) +
        0.2 * Math.cos(now * 16.2 - i * 1.1);

      const raw =
        (subWeight * (0.28 + kickEnv * 0.72) * lowEqFactor +
          midWeight * (0.2 + snareEnv * 0.48 + harmonicRipple * 0.34) * midEqFactor +
          highWeight * (0.14 + hihatEnv * 0.55 + harmonicRipple * 0.3) * highEqFactor) *
        volScale;

      const target = Math.max(0.06, Math.min(1, raw));
      outBands[i] = target > outBands[i] ? target : outBands[i] * 0.76 + target * 0.24;
    }
    return false;
  }

  public getLiveBandMetrics(
    isPlaying: boolean,
    bpm: number = 128,
    isNitro: boolean = false,
    volume: number = 80
  ): { bass: number; mid: number; high: number } {
    if (!isPlaying) return { bass: 0, mid: 0, high: 0 };
    const count = 24;
    this.getSpectrumBands(this.spectrumWorkBuffer, count, isPlaying, bpm, isNitro, volume);
    let b = 0;
    let m = 0;
    let h = 0;
    for (let i = 0; i < 8; i++) b += this.spectrumWorkBuffer[i];
    for (let i = 8; i < 16; i++) m += this.spectrumWorkBuffer[i];
    for (let i = 16; i < 24; i++) h += this.spectrumWorkBuffer[i];
    return {
      bass: Math.min(100, Math.round((b / 8) * 100)),
      mid: Math.min(100, Math.round((m / 8) * 100)),
      high: Math.min(100, Math.round((h / 8) * 100)),
    };
  }

  public setVolume(val: number) {
    // val 0 to 1
    const clamped = Math.max(0, Math.min(1, val));
    this.currentVolume = clamped;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.05);
    }
    if (this.fallbackAudio) {
      this.fallbackAudio.volume = clamped;
    }
  }

  public setNitro(active: boolean) {
    if (this.nitroGain && this.ctx) {
      const targetGain = active ? 1.22 : 1.0;
      this.nitroGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.08);
    }
  }

  public setEqualizer(
    low: number,
    mid: number,
    high: number,
    options?: { subBass?: number; presence?: number; reverbWet?: number; presetId?: string }
  ) {
    let subBass = options?.subBass ?? Math.round(low * 0.75);
    let lowVal = low;
    let midVal = mid;
    let presence = options?.presence ?? Math.round(mid * 0.4 + high * 0.4);
    let highVal = high;
    let reverbWet = options?.reverbWet ?? 0;

    // Fine-tuned studio curves for named acoustic presets
    switch (options?.presetId) {
      case 'NORMAL':
        subBass = 0;
        lowVal = 0;
        midVal = 0;
        presence = 0;
        highVal = 0;
        reverbWet = 0;
        break;
      case 'BASS':
        subBass = 11;
        lowVal = 8;
        midVal = -2.5;
        presence = 1.5;
        highVal = 3;
        reverbWet = 0.04;
        break;
      case 'STADIUM':
        subBass = 5;
        lowVal = 4;
        midVal = -1.5;
        presence = 4.5;
        highVal = 5.5;
        reverbWet = 0.58;
        break;
      case 'SOFT':
        subBass = 2;
        lowVal = 3;
        midVal = -2;
        presence = -4;
        highVal = -6.5;
        reverbWet = 0.08;
        break;
      case 'VOICE':
        subBass = -10;
        lowVal = -6;
        midVal = 6.5;
        presence = 8.5;
        highVal = 2;
        reverbWet = 0;
        break;
      default:
        break;
    }

    this.currentEqTilt = { low: lowVal, mid: midVal, high: highVal, reverb: reverbWet };

    if (!this.ctx || this.pureStreamMode) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const t = this.ctx.currentTime;
    if (this.subBassFilter) {
      this.subBassFilter.gain.setTargetAtTime(subBass, t, 0.06);
    }
    if (this.lowFilter) {
      this.lowFilter.gain.setTargetAtTime(lowVal, t, 0.06);
    }
    if (this.midFilter) {
      this.midFilter.gain.setTargetAtTime(midVal, t, 0.06);
    }
    if (this.presenceFilter) {
      this.presenceFilter.gain.setTargetAtTime(presence, t, 0.06);
    }
    if (this.highFilter) {
      this.highFilter.gain.setTargetAtTime(highVal, t, 0.06);
    }
    if (this.dryGain && this.reverbWetGain) {
      const clampedWet = Math.max(0, Math.min(0.65, reverbWet));
      this.dryGain.gain.setTargetAtTime(1.0 - clampedWet * 0.3, t, 0.08);
      this.reverbWetGain.gain.setTargetAtTime(clampedWet, t, 0.08);
    }
  }

  // --- COCKPIT REALISTIC SYNTHESIZED SOUND EFFECTS ---
  public playRevSound() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const t = this.ctx.currentTime;
    // Dual saw oscillators for rich V8 cylinder roar
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';

    // Start low, rev high, decay down
    osc1.frequency.setValueAtTime(65, t);
    osc1.frequency.exponentialRampToValueAtTime(240, t + 0.4);
    osc1.frequency.exponentialRampToValueAtTime(80, t + 1.1);

    osc2.frequency.setValueAtTime(68, t);
    osc2.frequency.exponentialRampToValueAtTime(248, t + 0.4);
    osc2.frequency.exponentialRampToValueAtTime(84, t + 1.1);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(1400, t + 0.4);
    filter.frequency.exponentialRampToValueAtTime(400, t + 1.1);

    gain.gain.setValueAtTime(0.01, t);
    gain.gain.linearRampToValueAtTime(0.4, t + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.15);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 1.2);
    osc2.stop(t + 1.2);
  }

  public playTurboBlowOff() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const t = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * 0.6;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = this.ctx.createBufferSource();
    whiteNoise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3500, t);
    filter.frequency.exponentialRampToValueAtTime(800, t + 0.5);
    filter.Q.value = 3.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, t);
    gain.gain.linearRampToValueAtTime(0.35, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);

    whiteNoise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    whiteNoise.start(t);
    whiteNoise.stop(t + 0.6);
  }

  public playNitroBlast() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.5);

    gain.gain.setValueAtTime(0.6, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.5);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.55);

    this.playTurboBlowOff();
  }

  public playCockpitBeep(pitch: number = 880) {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.setValueAtTime(pitch * 1.5, t + 0.06);

    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.16);
  }

  // --- SOM DE TOQUE TÁTIL DE ALTA TECNOLOGIA (COCKPIT TOUCH SOUND) ---
  public playTouchSound(type: 'click' | 'toggle' | 'switch' | 'tick' | 'heavy' = 'click') {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const t = this.ctx.currentTime;

    if (type === 'tick') {
      // Pequeno clique tátil de disco rotativo / knob
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1800, t);
      osc.frequency.exponentialRampToValueAtTime(700, t + 0.015);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.02);
      return;
    }

    if (type === 'toggle') {
      // Bipe afirmativo duplo e elegante
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, t);
      osc.frequency.setValueAtTime(1380, t + 0.035);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
      return;
    }

    if (type === 'switch') {
      // Clique de chave mecânica de cockpit automotivo
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1500, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.035);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.045);
      return;
    }

    if (type === 'heavy') {
      // Impacto firme de acionamento pesado (Nitro, Overdrive)
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.07);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.085);
      return;
    }

    // Padrão 'click': Micro-toque digital refinado e responsivo
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1150, t);
    osc.frequency.exponentialRampToValueAtTime(580, t + 0.028);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.035);
  }

  // --- SOM DE IGNIÇÃO AUTOMOTIVA (STARTER CRANK + VROOOOM) ---
  public playIgnitionSound() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const t = this.ctx.currentTime;

    // Etapa 1: Motor de partida girando rápido e agressivo (ch-ch mecânico esportivo)
    const crankOffsets = [0.0, 0.045];
    crankOffsets.forEach((offset, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110 + idx * 25, t + offset);
      osc.frequency.exponentialRampToValueAtTime(220 + idx * 30, t + offset + 0.035);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(450, t + offset);
      filter.Q.value = 2.0;

      gain.gain.setValueAtTime(0.01, t + offset);
      gain.gain.linearRampToValueAtTime(0.28, t + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.04);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t + offset);
      osc.stop(t + offset + 0.045);
    });

    // Etapa 2: Explosão imediata de combustão e aceleração de partida (VROOOOM!)
    const fireT = t + 0.08;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const subOsc = this.ctx.createOscillator();
    const roarFilter = this.ctx.createBiquadFilter();
    const roarGain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    subOsc.type = 'triangle';

    // Rotação subindo de 95Hz para 340Hz e depois estabilizando na lenta (85Hz)
    osc1.frequency.setValueAtTime(95, fireT);
    osc1.frequency.exponentialRampToValueAtTime(340, fireT + 0.38);
    osc1.frequency.exponentialRampToValueAtTime(88, fireT + 1.25);

    osc2.frequency.setValueAtTime(98, fireT);
    osc2.frequency.exponentialRampToValueAtTime(348, fireT + 0.38);
    osc2.frequency.exponentialRampToValueAtTime(91, fireT + 1.25);

    subOsc.frequency.setValueAtTime(48, fireT);
    subOsc.frequency.exponentialRampToValueAtTime(170, fireT + 0.38);
    subOsc.frequency.exponentialRampToValueAtTime(45, fireT + 1.25);

    roarFilter.type = 'lowpass';
    roarFilter.frequency.setValueAtTime(320, fireT);
    roarFilter.frequency.exponentialRampToValueAtTime(2400, fireT + 0.38);
    roarFilter.frequency.exponentialRampToValueAtTime(480, fireT + 1.25);

    roarGain.gain.setValueAtTime(0.01, fireT);
    roarGain.gain.linearRampToValueAtTime(0.5, fireT + 0.18);
    roarGain.gain.exponentialRampToValueAtTime(0.001, fireT + 1.35);

    osc1.connect(roarFilter);
    osc2.connect(roarFilter);
    subOsc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(this.ctx.destination);

    osc1.start(fireT);
    osc2.start(fireT);
    subOsc.start(fireT);
    osc1.stop(fireT + 1.4);
    osc2.stop(fireT + 1.4);
    subOsc.stop(fireT + 1.4);
  }

  // --- SOM DE DESLIGAMENTO DO MOTOR (ENGINE SHUTDOWN) ---
  public playEngineShutdownSound() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.42);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650, t);
    filter.frequency.exponentialRampToValueAtTime(90, t + 0.42);

    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.5);

    setTimeout(() => {
      this.playTouchSound('switch');
    }, 250);
  }

  // --- SOM DE CELEBRAÇÃO / CURTIDA NA RÁDIO (HEART CHIME & SPARKLE) ---
  public playCelebrationSound() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const t = this.ctx.currentTime;

    // Heart beat "thump-thump"
    const thump = (time: number) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(80, time);
      osc.frequency.exponentialRampToValueAtTime(35, time + 0.08);
      gain.gain.setValueAtTime(0.35, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(time);
      osc.stop(time + 0.1);
    };

    thump(t);
    thump(t + 0.14);

    // Chime chords (sparkle celebrate)
    const freqs = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    freqs.forEach((f, idx) => {
      if (!this.ctx) return;
      const noteT = t + 0.08 + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, noteT);
      gain.gain.setValueAtTime(0.12, noteT);
      gain.gain.exponentialRampToValueAtTime(0.001, noteT + 0.45);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(noteT);
      osc.stop(noteT + 0.5);
    });
  }

  // --- PLAY RAW PCM (24KHz) FROM GEMINI TTS ---
  public playPcmAudio(base64Audio: string) {
    try {
      if (!this.ctx) this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();

      const binaryString = atob(base64Audio);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // 16-bit PCM little endian
      const int16Array = new Int16Array(bytes.buffer);
      const numSamples = int16Array.length;
      const sampleRate = 24000;

      const audioBuffer = this.ctx.createBuffer(1, numSamples, sampleRate);
      const channelData = audioBuffer.getChannelData(0);

      for (let i = 0; i < numSamples; i++) {
        channelData[i] = int16Array[i] / 32768.0;
      }

      const bufferSource = this.ctx.createBufferSource();
      bufferSource.buffer = audioBuffer;
      bufferSource.connect(this.ctx.destination);
      bufferSource.start(0);
    } catch (e) {
      console.warn('Erro ao decodificar áudio PCM Gemini TTS:', e);
    }
  }
}

export const audioEngine = new AudioEngine();
