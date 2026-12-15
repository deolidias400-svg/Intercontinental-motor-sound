import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../utils/audioEngine';

interface Props {
  isPlaying: boolean;
  isNitro: boolean;
  enabled: boolean;
  bpm: number;
  volume: number;
  accentHex?: string;
  containerRef: React.RefObject<HTMLElement | null>;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = (hex || '#00f0ff').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return { r, g, b };
  }
  return { r: 0, g: 240, b: 255 };
}

export const ReactiveLedBorder: React.FC<Props> = ({
  isPlaying,
  isNitro,
  enabled,
  bpm,
  volume,
  accentHex = '#00f0ff',
  containerRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bandsRef = useRef<Float32Array>(new Float32Array(16));
  const propsRef = useRef({ isPlaying, isNitro, enabled, bpm, volume, accentHex });

  useEffect(() => {
    propsRef.current = { isPlaying, isNitro, enabled, bpm, volume, accentHex };
  }, [isPlaying, isNitro, enabled, bpm, volume, accentHex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.floor(rect.width * dpr));
      const h = Math.max(200, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let rollingBassAvg = 0.18;
    let beatFlash = 0;
    let smoothBass = 0;
    let lastBeatTime = 0;

    const drawLedPill = (
      x: number,
      y: number,
      w: number,
      h: number,
      intensity: number,
      r: number,
      g: number,
      b: number,
      dpr: number,
      isHotCorner = false
    ) => {
      const clamped = Math.max(0.08, Math.min(1, intensity));
      const radius = Math.min(w, h) * 0.5;

      // Off-state recessed diode housing
      ctx.fillStyle = 'rgba(8, 14, 28, 0.9)';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();

      // Active diode color & glow
      const alpha = clamped;
      const brightR = Math.min(255, Math.round(r + (255 - r) * clamped * 0.45));
      const brightG = Math.min(255, Math.round(g + (255 - g) * clamped * 0.45));
      const brightB = Math.min(255, Math.round(b + (255 - b) * clamped * 0.45));

      ctx.save();
      if (clamped > 0.25) {
        ctx.shadowColor = `rgba(${r}, ${g}, ${b}, ${Math.min(1, clamped * 0.95)})`;
        ctx.shadowBlur = (isHotCorner ? 16 : 11) * dpr * clamped;
      }
      ctx.fillStyle = `rgba(${brightR}, ${brightG}, ${brightB}, ${alpha})`;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fill();
      ctx.restore();
    };

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);

      const {
        isPlaying: playing,
        isNitro: nitro,
        enabled: isEnabled,
        bpm: trackBpm,
        volume: vol,
        accentHex: accent,
      } = propsRef.current;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (!isEnabled) return;

      const container = containerRef.current;
      const rectWidth = container ? container.getBoundingClientRect().width : w;
      const dpr = Math.max(1, w / Math.max(1, rectWidth));

      const bands = bandsRef.current;
      audioEngine.getSpectrumBands(bands, 16, playing, trackBpm || 128, nitro, vol);

      // Focus strictly on sub-bass & kick bands (bands 0..3)
      const rawBass = playing
        ? bands[0] * 0.42 + bands[1] * 0.32 + bands[2] * 0.18 + bands[3] * 0.08
        : 0;

      // Rolling baseline for accurate beat transient detection
      rollingBassAvg = rollingBassAvg * 0.92 + rawBass * 0.08;
      smoothBass = rawBass > smoothBass ? rawBass : smoothBass * 0.8 + rawBass * 0.2;

      const isKickTransient =
        playing &&
        rawBass > Math.max(0.24, rollingBassAvg * 1.16 + 0.04) &&
        now - lastBeatTime > 120;

      if (isKickTransient) {
        beatFlash = 1.0;
        lastBeatTime = now;
      } else {
        beatFlash *= playing ? 0.84 : 0.78;
      }

      const rgb = nitro ? { r: 255, g: 58, b: 28 } : hexToRgb(accent);
      const secondaryRgb = nitro
        ? { r: 251, g: 191, b: 36 }
        : {
            r: Math.min(255, Math.round(rgb.r * 0.55 + 115)),
            g: Math.min(255, Math.round(rgb.g * 0.55 + 115)),
            b: Math.min(255, Math.round(rgb.b * 0.55 + 70)),
          };

      const pad = 2.5 * dpr;
      const ledThick = 4 * dpr;
      const topCount = w > 640 * dpr ? 36 : 20;
      const sideCount = Math.max(14, Math.min(34, Math.floor(h / (26 * dpr))));

      // Standby subtle breathing glow when paused
      const standbyPulse = playing ? 0 : 0.16 + 0.12 * Math.sin(now * 0.0022);

      // Subtle rim glow wash on heavy kick beats
      if (playing && beatFlash > 0.12) {
        ctx.save();
        ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${beatFlash * 0.42})`;
        ctx.lineWidth = 3 * dpr;
        ctx.shadowColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${beatFlash * 0.85})`;
        ctx.shadowBlur = 18 * dpr;
        ctx.beginPath();
        ctx.roundRect(1.5 * dpr, 1.5 * dpr, w - 3 * dpr, h - 3 * dpr, 16 * dpr);
        ctx.stroke();
        ctx.restore();
      }

      // 1. TOP & BOTTOM HORIZONTAL LED RAILS (Symmetrical Center-Outward Beat Meter)
      const hSpan = w - pad * 4 - ledThick * 2;
      const hStep = hSpan / topCount;
      const hLedW = Math.max(4 * dpr, hStep * 0.68);
      const halfTop = (topCount - 1) / 2;

      for (let i = 0; i < topCount; i++) {
        const distFromCenter = Math.abs(i - halfTop) / Math.max(1, halfTop); // 0 center .. 1 corners
        const bandVal = bands[Math.min(15, Math.floor(distFromCenter * 8))];
        const x = pad * 2 + ledThick + i * hStep + (hStep - hLedW) * 0.5;

        let lit = standbyPulse;
        if (playing) {
          const threshold = distFromCenter * 0.88;
          const activeRatio = Math.max(0, (smoothBass * 1.18 + beatFlash * 0.35 - threshold) * 2.2);
          lit = Math.max(0.12, Math.min(1, activeRatio * 0.8 + bandVal * 0.35 + beatFlash * 0.3));
        }

        // Peak LEDs near corners flash amber/white on beat hits
        const useAlt = distFromCenter > 0.7 && beatFlash > 0.35;
        const c = useAlt ? secondaryRgb : rgb;

        // Top rail LED
        drawLedPill(x, pad, hLedW, ledThick, lit, c.r, c.g, c.b, dpr, distFromCenter > 0.85);
        // Bottom rail LED
        drawLedPill(x, h - pad - ledThick, hLedW, ledThick, lit, c.r, c.g, c.b, dpr, distFromCenter > 0.85);
      }

      // 2. LEFT & RIGHT VERTICAL LED RAILS (Pulsing Up/Down with Bass Kick)
      const vSpan = h - pad * 4 - ledThick * 2;
      const vStep = vSpan / sideCount;
      const vLedH = Math.max(4 * dpr, vStep * 0.64);
      const halfSide = (sideCount - 1) / 2;

      for (let j = 0; j < sideCount; j++) {
        const distFromMid = Math.abs(j - halfSide) / Math.max(1, halfSide);
        const y = pad * 2 + ledThick + j * vStep + (vStep - vLedH) * 0.5;

        let lit = standbyPulse;
        if (playing) {
          const bandIdx = Math.min(15, Math.floor(distFromMid * 6));
          const energy = smoothBass * 0.85 + beatFlash * 0.5 + bands[bandIdx] * 0.25;
          const activeRatio = Math.max(0, (energy - distFromMid * 0.72) * 1.85);
          lit = Math.max(0.12, Math.min(1, activeRatio));
        }

        const useAlt = distFromMid > 0.72 && beatFlash > 0.4;
        const c = useAlt ? secondaryRgb : rgb;

        // Left rail LED
        drawLedPill(pad, y, ledThick, vLedH, lit, c.r, c.g, c.b, dpr, distFromMid > 0.85);
        // Right rail LED
        drawLedPill(w - pad - ledThick, y, ledThick, vLedH, lit, c.r, c.g, c.b, dpr, distFromMid > 0.85);
      }

      // 3. FOUR HIGH-INTENSITY CORNER BEAT STROBE NODES
      const cornerIntensity = playing ? Math.min(1, 0.22 + beatFlash * 0.95) : standbyPulse * 1.4;
      const cornerColor = beatFlash > 0.55 ? secondaryRgb : rgb;
      const cSize = 5.5 * dpr;
      const corners = [
        [pad, pad],
        [w - pad - cSize, pad],
        [pad, h - pad - cSize],
        [w - pad - cSize, h - pad - cSize],
      ];
      for (const [cx, cy] of corners) {
        drawLedPill(cx, cy, cSize, cSize, cornerIntensity, cornerColor.r, cornerColor.g, cornerColor.b, dpr, true);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [containerRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-20"
    />
  );
};
