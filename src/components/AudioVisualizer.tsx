import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../utils/audioEngine';
import { Eye, EyeOff, Activity } from 'lucide-react';

interface Props {
  isPlaying: boolean;
  isNitro: boolean;
  themeHue: number;
  bpm?: number;
  volume?: number;
  ignitionPulse?: number;
}

const BAR_COUNT = 56;

export const AudioVisualizer: React.FC<Props> = ({
  isPlaying,
  isNitro,
  themeHue,
  bpm = 128,
  volume = 80,
  ignitionPulse = 0,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bandsRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));
  const peakCapsRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));
  const peakHoldTimersRef = useRef<Float32Array>(new Float32Array(BAR_COUNT));
  const ignitionEnergyRef = useRef<number>(0);
  const ignitionSparksRef = useRef<
    { x: number; y: number; vx: number; vy: number; size: number; life: number; maxLife: number; hue: number }[]
  >([]);
  const lastIgnitionPulseRef = useRef<number>(ignitionPulse);
  const [visMode, setVisMode] = useState<'spectrogram' | 'mirror' | 'oscilloscope' | 'radar'>('spectrogram');
  const [colorScheme, setColorScheme] = useState<'rainbow' | 'sunset' | 'matrix' | 'volcano' | 'cyan'>('cyan');
  const [showHudStamp, setShowHudStamp] = useState<boolean>(false);

  useEffect(() => {
    if (!ignitionPulse || ignitionPulse === lastIgnitionPulseRef.current) return;
    lastIgnitionPulseRef.current = ignitionPulse;
    ignitionEnergyRef.current = 1.0;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.65;

    for (let i = 0; i < 48; i++) {
      const spreadX = (Math.random() - 0.5) * w * 0.65;
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
      const speed = 130 + Math.random() * 340;
      ignitionSparksRef.current.push({
        x: cx + spreadX * 0.35,
        y: cy + (Math.random() - 0.5) * h * 0.25,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.8 + Math.random() * 2.8,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.75,
        hue: isNitro ? 10 + Math.random() * 25 : Math.random() < 0.3 ? 190 : 28 + Math.random() * 28,
      });
    }
  }, [ignitionPulse, isNitro]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(300, Math.floor(rect.width * dpr));
      canvas.height = Math.max(170, Math.floor(rect.height * dpr));
    };

    resizeCanvas();
    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let animId: number;
    let lastTime = performance.now();

    const getAccentHex = () => {
      if (isNitro) return '#ff4d2e';
      if (colorScheme === 'sunset') return '#ec4899';
      if (colorScheme === 'volcano') return '#ff4433';
      if (colorScheme === 'matrix') return '#10b981';
      if (colorScheme === 'rainbow') return '#38bdf8';
      return '#00f0ff';
    };

    const getBarColor = (idx: number, total: number, level: number) => {
      if (isNitro) {
        return level > 0.78 ? '#fef08a' : level > 0.45 ? '#ff5522' : '#b91c1c';
      }
      if (colorScheme === 'rainbow') {
        const hue = (idx / total) * 300;
        return `hsl(${hue}, 95%, ${46 + level * 26}%)`;
      }
      if (colorScheme === 'sunset') {
        return level > 0.78 ? '#fde047' : level > 0.42 ? '#f97316' : '#d946ef';
      }
      if (colorScheme === 'volcano') {
        return level > 0.78 ? '#fef08a' : level > 0.42 ? '#ef4444' : '#991b1b';
      }
      if (colorScheme === 'matrix') {
        return level > 0.78 ? '#a7f3d0' : level > 0.42 ? '#10b981' : '#047857';
      }
      return level > 0.8 ? '#e0faff' : level > 0.44 ? '#00f0ff' : '#0284c7';
    };

    const render = (now: number) => {
      animId = requestAnimationFrame(render);
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const width = canvas.width;
      const height = canvas.height;
      const bands = bandsRef.current;
      const peaks = peakCapsRef.current;
      const holds = peakHoldTimersRef.current;

      // Crisp background clear + subtle precision analyzer grid (no muddy smear)
      ctx.fillStyle = isNitro ? '#120305' : '#020b1b';
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = isNitro ? 'rgba(239, 68, 68, 0.1)' : 'rgba(0, 240, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let g = 1; g < 5; g++) {
        const gy = Math.round((height / 5) * g) + 0.5;
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
      }
      for (let gx = 1; gx < 8; gx++) {
        const xPos = Math.round((width / 8) * gx) + 0.5;
        ctx.moveTo(xPos, 0);
        ctx.lineTo(xPos, height);
      }
      ctx.stroke();

      audioEngine.getSpectrumBands(bands, BAR_COUNT, isPlaying, bpm, isNitro, volume);

      // Inject decaying V8 ignition shockwave ripple across spectrum bands
      if (ignitionEnergyRef.current > 0.01) {
        const waveStrength = ignitionEnergyRef.current;
        const waveFront = (1 - waveStrength) * (BAR_COUNT * 0.55);
        for (let i = 0; i < BAR_COUNT; i++) {
          const distFromCenter = Math.abs(i - BAR_COUNT * 0.5);
          const wavePulse = Math.exp(-Math.pow(distFromCenter - waveFront, 2) / 28);
          bands[i] = Math.min(1, bands[i] + waveStrength * (0.35 + 0.65 * wavePulse));
        }
        ignitionEnergyRef.current = Math.max(0, ignitionEnergyRef.current - dt * 1.15);
      }

      // Update delta-normalized peak caps for ultra-crisp ballistic drop
      for (let i = 0; i < BAR_COUNT; i++) {
        const val = bands[i];
        if (val >= peaks[i]) {
          peaks[i] = val;
          holds[i] = 0.14;
        } else if (holds[i] > 0) {
          holds[i] -= dt;
        } else {
          peaks[i] = Math.max(val, peaks[i] - dt * 1.15);
        }
      }

      const hasEnergy = isPlaying || peaks.some((p) => p > 0.02) || ignitionSparksRef.current.length > 0;

      if (!hasEnergy) {
        const idleColor = isNitro ? 'rgba(255, 90, 60, 0.48)' : 'rgba(0, 240, 255, 0.45)';
        ctx.strokeStyle = idleColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const t = now * 0.0028;
        for (let x = 0; x <= width; x += 6) {
          const y = height / 2 + Math.sin(x * 0.022 + t) * (height * 0.04);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        return;
      }

      if (visMode === 'spectrogram' || visMode === 'mirror') {
        const step = width / BAR_COUNT;
        const barW = Math.max(2, step - Math.max(1.5, step * 0.22));
        const segGap = Math.max(1.5, height * 0.012);
        const segH = Math.max(3, height * 0.032);
        const usableH = visMode === 'mirror' ? height * 0.44 : height * 0.9;

        for (let i = 0; i < BAR_COUNT; i++) {
          const level = bands[i];
          const x = i * step + (step - barW) * 0.5;
          const barH = level * usableH;

          // Draw crisp LED segments for high-speed studio clarity
          const totalSegs = Math.floor(barH / (segH + segGap));
          for (let s = 0; s < totalSegs; s++) {
            const segLevel = (s + 1) / Math.max(1, Math.floor(usableH / (segH + segGap)));
            ctx.fillStyle = getBarColor(i, BAR_COUNT, segLevel);
            if (visMode === 'mirror') {
              const offset = s * (segH + segGap);
              ctx.fillRect(x, height / 2 - offset - segH, barW, segH);
              ctx.fillRect(x, height / 2 + offset, barW, segH);
            } else {
              const segY = height - (s + 1) * (segH + segGap);
              ctx.fillRect(x, segY, barW, segH);
            }
          }

          // Top bright peak cap
          const capLevel = peaks[i];
          if (capLevel > 0.02) {
            ctx.fillStyle = isNitro ? '#fef08a' : '#ffffff';
            const capOffset = capLevel * usableH;
            if (visMode === 'mirror') {
              ctx.fillRect(x, Math.max(2, height / 2 - capOffset - 3), barW, 2.5);
              ctx.fillRect(x, Math.min(height - 4, height / 2 + capOffset), barW, 2.5);
            } else {
              ctx.fillRect(x, Math.max(2, height - capOffset - 3), barW, 2.5);
            }
          }
        }
      } else if (visMode === 'oscilloscope') {
        const timeData = audioEngine.getTimeDomainData();
        let hasRealWave = false;
        for (let i = 0; i < timeData.length; i += 8) {
          if (Math.abs(timeData[i] - 128) > 2) {
            hasRealWave = true;
            break;
          }
        }

        const accent = getAccentHex();
        ctx.lineWidth = Math.max(2, width * 0.003);
        ctx.strokeStyle = accent;
        ctx.shadowBlur = 10;
        ctx.shadowColor = accent;
        ctx.beginPath();

        if (hasRealWave && timeData.length > 0) {
          const slice = width / timeData.length;
          for (let i = 0; i < timeData.length; i++) {
            const v = (timeData[i] - 128) / 128;
            const y = height / 2 + v * height * 0.44;
            const x = i * slice;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        } else {
          const avgEnergy = bands.reduce((acc, b) => acc + b, 0) / BAR_COUNT;
          const t = now * 0.014;
          const samples = 140;
          for (let i = 0; i <= samples; i++) {
            const p = i / samples;
            const env = Math.sin(p * Math.PI);
            const bandVal = bands[Math.min(BAR_COUNT - 1, Math.floor(p * BAR_COUNT))];
            const wave =
              Math.sin(p * 22 + t) * (0.35 + bandVal * 0.65) +
              Math.cos(p * 47 - t * 1.4) * (0.25 + avgEnergy * 0.5);
            const y = height / 2 + wave * height * 0.24 * env;
            const x = p * width;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else if (visMode === 'radar') {
        const cx = width / 2;
        const cy = height / 2;
        const radius = Math.min(cx, cy) * 0.82;
        const accent = getAccentHex();

        ctx.strokeStyle = isNitro ? 'rgba(255, 90, 60, 0.22)' : 'rgba(0, 240, 255, 0.22)';
        ctx.lineWidth = 1;
        for (let r = 1; r <= 3; r++) {
          ctx.beginPath();
          ctx.arc(cx, cy, (radius / 3) * r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Radial spectrum spokes around planet radar core
        for (let i = 0; i < BAR_COUNT; i++) {
          const angle = (i / BAR_COUNT) * Math.PI * 2 - Math.PI / 2;
          const innerR = radius * 0.36;
          const outerR = innerR + bands[i] * radius * 0.6;
          ctx.strokeStyle = getBarColor(i, BAR_COUNT, bands[i]);
          ctx.lineWidth = Math.max(2, (radius * 0.04));
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
          ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
          ctx.stroke();
        }

        const sweep = (now * 0.003) % (Math.PI * 2);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(sweep) * radius, cy + Math.sin(sweep) * radius);
        ctx.stroke();
      }

      // Overlay V8 ignition sparks & expanding shockwave ring inside the spectrum canvas
      const sparks = ignitionSparksRef.current;
      if (ignitionEnergyRef.current > 0.02) {
        const progress = 1 - ignitionEnergyRef.current;
        const maxR = Math.hypot(width * 0.5, height * 0.5);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = isNitro ? '#ff5522' : '#fbbf24';
        ctx.globalAlpha = ignitionEnergyRef.current * 0.7;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.65, 12 + progress * maxR * 0.9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (sparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = sparks.length - 1; i >= 0; i--) {
          const sp = sparks[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            sparks.splice(i, 1);
            continue;
          }
          const prevX = sp.x;
          const prevY = sp.y;
          sp.vx *= Math.pow(0.95, dt * 60);
          sp.vy = sp.vy * Math.pow(0.95, dt * 60) + 260 * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;

          const alpha = 1 - sp.life / sp.maxLife;
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = `hsla(${sp.hue}, 100%, 66%, ${alpha})`;
          ctx.lineWidth = sp.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying, isNitro, visMode, colorScheme, bpm, volume]);

  const cycleMode = () => {
    audioEngine.playTouchSound('switch');
    const order: ('spectrogram' | 'mirror' | 'oscilloscope' | 'radar')[] = [
      'spectrogram',
      'mirror',
      'oscilloscope',
      'radar',
    ];
    const next = order[(order.indexOf(visMode) + 1) % order.length];
    setVisMode(next);
  };

  return (
    <div className="blue-lcd-screen p-3.5 sm:p-4 flex flex-col gap-2">
      <div className="flex flex-wrap justify-between items-center gap-2 lcd-header-badge z-20 relative">
        <span className="flex items-center gap-1.5 uppercase font-bold lcd-text-cyan">
          <Activity className="w-3.5 h-3.5 text-amber-400" />
          <span>[ LCD-04: ESPECTRO HD 60FPS ]</span>
          <span className="text-amber-300 font-bold ml-1 hidden sm:inline">
            {isNitro ? '• NITRO RESONANCE' : '• ZERO-LAG FFT'}
          </span>
        </span>

        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-between sm:justify-end">
          <div className="flex items-center gap-1 bg-[#001026] p-1 rounded-lg border border-[#004b99] overflow-x-auto scrollbar-none">
            {[
              { id: 'cyan' as const, label: 'CYAN', active: 'bg-cyan-500 text-black shadow-[0_0_8px_#00f0ff]', idle: 'text-sky-400' },
              { id: 'rainbow' as const, label: 'RGB', active: 'bg-gradient-to-r from-red-500 via-amber-400 to-cyan-400 text-black shadow-[0_0_8px_#ffea00]', idle: 'text-amber-300' },
              { id: 'sunset' as const, label: 'SUNSET', active: 'bg-gradient-to-r from-pink-500 to-amber-500 text-white shadow-[0_0_8px_#ec4899]', idle: 'text-pink-300' },
              { id: 'volcano' as const, label: 'VOLCANO', active: 'bg-gradient-to-r from-red-600 to-amber-500 text-white shadow-[0_0_8px_#ef4444]', idle: 'text-rose-300' },
              { id: 'matrix' as const, label: 'RACING', active: 'bg-emerald-500 text-black shadow-[0_0_8px_#10b981]', idle: 'text-emerald-300' },
            ].map((pal) => (
              <button
                key={pal.id}
                onClick={() => {
                  audioEngine.playTouchSound('tick');
                  setColorScheme(pal.id);
                }}
                className={`shrink-0 px-2 py-1 rounded text-[9px] font-black uppercase font-mono-tech cursor-pointer transition-all ${
                  colorScheme === pal.id ? pal.active : `${pal.idle} hover:text-white`
                }`}
              >
                {pal.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-[#001026] p-1 rounded-lg border border-[#004b99]">
            {[
              { id: 'spectrogram' as const, label: 'BARRAS' },
              { id: 'mirror' as const, label: 'ESPELHO' },
              { id: 'oscilloscope' as const, label: 'OSCILO' },
              { id: 'radar' as const, label: 'RADAR' },
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => {
                  audioEngine.playTouchSound('switch');
                  setVisMode(mode.id);
                }}
                className={`px-2 py-1 rounded text-[9px] font-bold uppercase transition-all font-mono-tech cursor-pointer ${
                  visMode === mode.id
                    ? 'bg-cyan-500 text-black font-black shadow-[0_0_8px_#00f0ff]'
                    : 'text-sky-400 hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowHudStamp((prev) => !prev)}
              className="p-1 rounded text-sky-400 hover:text-cyan-300 cursor-pointer"
              title={showHudStamp ? 'Ocultar selo central' : 'Mostrar selo central'}
            >
              {showHudStamp ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            </button>
          </div>
        </div>
      </div>

      <div
        ref={containerRef}
        onClick={cycleMode}
        title="Clique no espectrograma para alternar o modo visual"
        className="w-full h-48 sm:h-56 rounded-xl overflow-hidden relative bg-[#020b1b] border border-[#004b99] z-20 cursor-pointer group"
        style={{ filter: `hue-rotate(${themeHue}deg)` }}
      >
        <canvas ref={canvasRef} className="w-full h-full block" />

        {showHudStamp && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4">
            <div className="bg-[#00122e]/75 border border-[#0077e6] px-4 py-1.5 rounded-xl text-center backdrop-blur-sm">
              <div className="text-[8px] text-cyan-300 font-black tracking-[0.25em] font-mono-tech uppercase">
                INTERCONTINENTAL DSP 60FPS
              </div>
              <div className="text-xs text-white font-black tracking-widest font-mono-tech">
                HIGH-PERFORMANCE AUDIO
              </div>
            </div>
          </div>
        )}

        <div className="absolute top-2 left-2 text-[8px] font-mono-tech text-sky-400/80 tracking-wider pointer-events-none">
          FFT 1024 • 60FPS
        </div>
        <div className="absolute top-2 right-2 text-[8px] font-mono-tech text-sky-400/80 tracking-wider pointer-events-none">
          56 BANDAS DSP
        </div>
        <div className="absolute bottom-2 left-2 text-[8px] font-mono-tech lcd-text-cyan tracking-wider pointer-events-none">
          {isPlaying ? 'SINCRONIA ATIVA • TOQUE P/ MUDAR MODO' : 'STANDBY'}
        </div>
      </div>
    </div>
  );
};
