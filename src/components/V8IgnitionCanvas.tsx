import React, { useEffect, useRef } from 'react';

export interface IgnitionEvent {
  id: number;
  origin?: { x: number; y: number };
  mode?: 'ignition' | 'nitro';
}

interface Props {
  ignitionEvent: IgnitionEvent;
  isNitro: boolean;
  isPlaying?: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  hue: number;
  saturation: number;
  lightness: number;
  drag: number;
  gravity: number;
  kind: 'spark' | 'ember' | 'plasma' | 'smoke' | 'nitroFlame';
  alphaScale?: number;
  trail: { x: number; y: number }[];
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface CylinderBlast {
  delayMs: number;
  fired: boolean;
  xOffset: number;
  yOffset: number;
  angle: number;
  label: string;
}

// Realistic V8 firing order (1-8-4-3-6-5-7-2)
const V8_FIRING_SEQUENCE = [1, 8, 4, 3, 6, 5, 7, 2];

export const V8IgnitionCanvas: React.FC<Props> = ({
  ignitionEvent,
  isNitro,
  isPlaying = false,
  containerRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<SparkParticle[]>([]);
  const ringsRef = useRef<ShockwaveRing[]>([]);
  const cylindersRef = useRef<CylinderBlast[]>([]);
  const blastStartRef = useRef<number>(0);
  const flashAlphaRef = useRef<number>(0);
  const flashModeRef = useRef<'ignition' | 'nitro'>('ignition');
  const animIdRef = useRef<number | null>(null);
  const lastIdRef = useRef<number>(0);
  const originLocalRef = useRef<{ x: number; y: number }>({ x: 300, y: 120 });
  const isNitroRef = useRef<boolean>(isNitro);
  const isPlayingRef = useRef<boolean>(isPlaying);

  useEffect(() => {
    isNitroRef.current = isNitro;
  }, [isNitro]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(300, Math.floor(rect.width * dpr));
      canvas.height = Math.max(200, Math.floor(rect.height * dpr));
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef]);

  useEffect(() => {
    const shouldRun =
      (ignitionEvent.id && ignitionEvent.id !== lastIdRef.current) ||
      isNitro;

    if (!shouldRun) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const dpr = canvas.width / Math.max(1, rect.width);

    const spawnExhaustSmokeBurst = (
      sx: number,
      sy: number,
      count: number,
      nitroStyle: boolean,
      dirX = 1,
      dirY = -1
    ) => {
      for (let i = 0; i < count; i++) {
        const angleSpread = Math.atan2(dirY, dirX) + (Math.random() - 0.5) * 1.15;
        const speed = (38 + Math.random() * (nitroStyle ? 155 : 105)) * dpr;
        const warmTint = nitroStyle && Math.random() < 0.35;
        particlesRef.current.push({
          x: sx + (Math.random() - 0.5) * 16 * dpr,
          y: sy + (Math.random() - 0.5) * 10 * dpr,
          vx: Math.cos(angleSpread) * speed,
          vy: Math.sin(angleSpread) * speed - (15 + Math.random() * 35) * dpr,
          size: (11 + Math.random() * (nitroStyle ? 22 : 16)) * dpr,
          life: 0,
          maxLife: 0.95 + Math.random() * 0.95,
          hue: warmTint ? 22 + Math.random() * 20 : 210,
          saturation: warmTint ? 65 : 16,
          lightness: warmTint ? 58 : 74 + Math.random() * 16,
          drag: 0.945,
          gravity: -52 * dpr,
          kind: 'smoke',
          alphaScale: nitroStyle ? 0.42 : 0.32,
          trail: [],
        });
      }
    };

    const spawnV8Sparks = (
      sx: number,
      sy: number,
      count: number,
      nitroStyle: boolean,
      baseAngle?: number
    ) => {
      for (let i = 0; i < count; i++) {
        const angle =
          baseAngle !== undefined
            ? baseAngle + (Math.random() - 0.5) * 1.15
            : (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const speed = ((nitroStyle ? 280 : 210) + Math.random() * 580) * dpr;
        const isBlueNitro = nitroStyle && Math.random() < 0.32;
        const isCyanCore = !nitroStyle && Math.random() < 0.28;
        particlesRef.current.push({
          x: sx,
          y: sy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35 * dpr,
          size: (1.7 + Math.random() * 2.9) * dpr,
          life: 0,
          maxLife: 0.48 + Math.random() * 0.65,
          hue: isBlueNitro
            ? 192 + Math.random() * 18
            : isCyanCore
            ? 190
            : nitroStyle
            ? 8 + Math.random() * 32
            : 26 + Math.random() * 28,
          saturation: 100,
          lightness: 60 + Math.random() * 34,
          drag: 0.94,
          gravity: 340 * dpr,
          kind: Math.random() < 0.22 ? 'ember' : 'spark',
          trail: [],
        });
      }
    };

    if (ignitionEvent.id && ignitionEvent.id !== lastIdRef.current) {
      lastIdRef.current = ignitionEvent.id;
      const mode: 'ignition' | 'nitro' =
        ignitionEvent.mode || (isNitro ? 'nitro' : 'ignition');
      flashModeRef.current = mode;

      let cx = canvas.width * 0.5;
      let cy = Math.min(canvas.height * 0.24, 175 * dpr);

      if (ignitionEvent.origin) {
        const localX = (ignitionEvent.origin.x - rect.left) * dpr;
        const localY = (ignitionEvent.origin.y - rect.top) * dpr;
        if (localX >= 0 && localX <= canvas.width && localY >= 0 && localY <= canvas.height) {
          cx = localX;
          cy = localY;
        }
      }

      originLocalRef.current = { x: cx, y: cy };
      blastStartRef.current = performance.now();
      flashAlphaRef.current = mode === 'nitro' ? 1.0 : 0.92;

      const nitroVisual = mode === 'nitro' || isNitro;
      const rings = ringsRef.current;

      // 1. Expanding dual ignition / nitro shockwave rings
      rings.push(
        {
          x: cx,
          y: cy,
          radius: 10 * dpr,
          maxRadius: Math.max(canvas.width, canvas.height) * (nitroVisual ? 0.52 : 0.42),
          life: 0,
          maxLife: 0.65,
          color: nitroVisual ? 'rgba(255, 68, 34, 0.95)' : 'rgba(251, 191, 36, 0.95)',
          lineWidth: (nitroVisual ? 6 : 5) * dpr,
        },
        {
          x: cx,
          y: cy,
          radius: 6 * dpr,
          maxRadius: Math.max(canvas.width, canvas.height) * 0.64,
          life: 0,
          maxLife: 0.94,
          color: nitroVisual ? 'rgba(56, 189, 248, 0.92)' : 'rgba(0, 240, 255, 0.85)',
          lineWidth: 3 * dpr,
        }
      );

      // 2. High-velocity V8 spark burst + billowing exhaust smoke around origin & V8 logo exhaust
      spawnV8Sparks(cx, cy, nitroVisual ? 88 : 72, nitroVisual);
      spawnExhaustSmokeBurst(cx, cy, nitroVisual ? 22 : 16, nitroVisual, 0.4, -1);

      // Twin exhaust plume from top-left V8 Engine Logo pipes
      const logoExhaustX = Math.min(canvas.width * 0.25, 118 * dpr);
      const logoExhaustY = 54 * dpr;
      spawnExhaustSmokeBurst(logoExhaustX, logoExhaustY, nitroVisual ? 18 : 14, nitroVisual, 0.9, -0.75);
      spawnV8Sparks(logoExhaustX, logoExhaustY, nitroVisual ? 26 : 16, nitroVisual, -0.55);

      // Nitro twin rear exhaust flame jets on bottom corners
      if (nitroVisual) {
        const leftExX = 36 * dpr;
        const rightExX = canvas.width - 36 * dpr;
        const bottomExY = canvas.height - 26 * dpr;
        spawnExhaustSmokeBurst(leftExX, bottomExY, 14, true, -0.6, -0.8);
        spawnExhaustSmokeBurst(rightExX, bottomExY, 14, true, 0.6, -0.8);
        spawnV8Sparks(leftExX, bottomExY, 24, true, -Math.PI * 0.68);
        spawnV8Sparks(rightExX, bottomExY, 24, true, -Math.PI * 0.32);

        for (let f = 0; f < 18; f++) {
          const onLeft = f % 2 === 0;
          const fx = onLeft ? leftExX : rightExX;
          const jetDir = onLeft ? -Math.PI * 0.72 : -Math.PI * 0.28;
          const ang = jetDir + (Math.random() - 0.5) * 0.4;
          const spd = (190 + Math.random() * 290) * dpr;
          particlesRef.current.push({
            x: fx,
            y: bottomExY,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            size: (7 + Math.random() * 11) * dpr,
            life: 0,
            maxLife: 0.38 + Math.random() * 0.26,
            hue: Math.random() < 0.45 ? 196 : 18 + Math.random() * 24,
            saturation: 100,
            lightness: 64,
            drag: 0.92,
            gravity: -30 * dpr,
            kind: 'nitroFlame',
            trail: [],
          });
        }
      }

      // 3. Swirling plasma core orbs
      for (let i = 0; i < 24; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (70 + Math.random() * 210) * dpr;
        particlesRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: (5 + Math.random() * 9) * dpr,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.45,
          hue: nitroVisual ? (i % 3 === 0 ? 196 : 14) : Math.random() > 0.45 ? 40 : 192,
          saturation: 100,
          lightness: 65,
          drag: 0.92,
          gravity: -45 * dpr,
          kind: 'plasma',
          trail: [],
        });
      }

      // 4. Staggered V8 8-Cylinder Firing Sequence (V-Bank Left & Right)
      cylindersRef.current = V8_FIRING_SEQUENCE.map((cylNum, stepIdx) => {
        const isLeftBank = cylNum % 2 === 1;
        const bankRow = Math.floor((cylNum - 1) / 2); // 0..3
        const spreadX = (bankRow - 1.5) * 44 * dpr;
        const bankY = isLeftBank ? -26 * dpr : 26 * dpr;
        const jetAngle = isLeftBank
          ? -Math.PI * 0.65 + bankRow * 0.18
          : -Math.PI * 0.35 - bankRow * 0.18;
        return {
          delayMs: stepIdx * 48,
          fired: false,
          xOffset: spreadX,
          yOffset: bankY,
          angle: jetAngle,
          label: `C${cylNum}`,
        };
      });
    }

    const spawnCylinderFire = (cyl: CylinderBlast) => {
      const ox = originLocalRef.current.x + cyl.xOffset;
      const oy = originLocalRef.current.y + cyl.yOffset;
      const nitroVisual = isNitroRef.current || flashModeRef.current === 'nitro';

      ringsRef.current.push({
        x: ox,
        y: oy,
        radius: 4 * dpr,
        maxRadius: 58 * dpr,
        life: 0,
        maxLife: 0.36,
        color: nitroVisual ? 'rgba(255, 90, 40, 0.85)' : 'rgba(251, 191, 36, 0.85)',
        lineWidth: 2 * dpr,
      });

      spawnV8Sparks(ox, oy, 18, nitroVisual, cyl.angle);
      if (Math.random() < 0.65) {
        spawnExhaustSmokeBurst(ox, oy, 2, nitroVisual, Math.cos(cyl.angle), Math.sin(cyl.angle));
      }
    };

    if (animIdRef.current) {
      return;
    }

    let lastTime = performance.now();
    let continuousEmitClock = 0;

    const step = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const elapsedMs = now - blastStartRef.current;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const curRect = container.getBoundingClientRect();
      const curDpr = canvas.width / Math.max(1, curRect.width);

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Fire staggered V8 cylinders
      for (const cyl of cylindersRef.current) {
        if (!cyl.fired && elapsedMs >= cyl.delayMs) {
          cyl.fired = true;
          spawnCylinderFire(cyl);
        }
      }

      // Continuous subtle Nitro exhaust smoke + backfire sparks while Nitro is engaged
      if (isNitroRef.current) {
        continuousEmitClock += dt;
        if (continuousEmitClock >= 0.085) {
          continuousEmitClock = 0;
          const exhaustX = Math.min(canvas.width * 0.25, 118 * curDpr);
          const exhaustY = 54 * curDpr;

          if (particlesRef.current.length < 220) {
            spawnExhaustSmokeBurst(exhaustX, exhaustY, 1, true, 0.9, -0.75);

            if (Math.random() < (isPlayingRef.current ? 0.55 : 0.35)) {
              spawnV8Sparks(exhaustX, exhaustY, 3, true, -0.55);
            }

            // Bottom corner twin exhaust backfire pulses
            if (Math.random() < 0.38) {
              const onLeft = Math.random() < 0.5;
              const bx = onLeft ? 34 * curDpr : canvas.width - 34 * curDpr;
              const by = canvas.height - 26 * curDpr;
              spawnExhaustSmokeBurst(bx, by, 1, true, onLeft ? -0.5 : 0.5, -0.9);
              spawnV8Sparks(bx, by, 3, true, onLeft ? -Math.PI * 0.66 : -Math.PI * 0.34);
            }
          }
        }
      }

      // Update particle physics first
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particlesRef.current.splice(i, 1);
          continue;
        }

        if (p.kind !== 'smoke') {
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 5) p.trail.shift();
        }

        const dragFactor = Math.pow(p.drag, dt * 60);
        p.vx *= dragFactor;
        p.vy = p.vy * dragFactor + p.gravity * dt;
        if (p.kind === 'smoke') {
          p.vx += Math.sin(now * 0.005 + i) * 14 * curDpr * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      // PASS 1: Volumetric Exhaust Smoke Clouds (source-over so smoke looks rich & natural)
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      for (const p of particlesRef.current) {
        if (p.kind !== 'smoke') continue;
        const t = p.life / p.maxLife;
        const alpha =
          (t < 0.18 ? t / 0.18 : 1 - Math.pow((t - 0.18) / 0.82, 1.35)) *
          (p.alphaScale ?? 0.34);
        if (alpha <= 0.01) continue;
        const rad = p.size * (0.75 + t * 2.15);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
        g.addColorStop(0, `hsla(${p.hue}, ${p.saturation}%, ${p.lightness}%, ${alpha})`);
        g.addColorStop(0.55, `hsla(${p.hue}, ${Math.max(8, p.saturation - 10)}%, ${Math.max(38, p.lightness - 18)}%, ${alpha * 0.55})`);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // PASS 2: Flash bloom at ignition / nitro center
      if (flashAlphaRef.current > 0.01) {
        const { x: fx, y: fy } = originLocalRef.current;
        const nitroMode = flashModeRef.current === 'nitro' || isNitroRef.current;
        const grad = ctx.createRadialGradient(fx, fy, 0, fx, fy, 175 * curDpr);
        grad.addColorStop(0, `rgba(255, 255, 235, ${flashAlphaRef.current})`);
        grad.addColorStop(
          0.35,
          nitroMode
            ? `rgba(255, 70, 20, ${flashAlphaRef.current * 0.78})`
            : `rgba(251, 191, 36, ${flashAlphaRef.current * 0.65})`
        );
        grad.addColorStop(
          0.7,
          nitroMode
            ? `rgba(56, 189, 248, ${flashAlphaRef.current * 0.32})`
            : `rgba(0, 240, 255, ${flashAlphaRef.current * 0.25})`
        );
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fx, fy, 175 * curDpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        flashAlphaRef.current *= Math.pow(0.04, dt);
      }

      // PASS 3: Shockwave Rings, Nitro Flames, Plasma & V8 Sparks (lighter additive glow)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = ringsRef.current.length - 1; i >= 0; i--) {
        const ring = ringsRef.current[i];
        ring.life += dt;
        const progress = Math.min(1, ring.life / ring.maxLife);
        if (progress >= 1) {
          ringsRef.current.splice(i, 1);
          continue;
        }
        const eased = 1 - Math.pow(1 - progress, 3);
        const r = ring.radius + (ring.maxRadius - ring.radius) * eased;
        const alpha = (1 - progress) * 0.85;

        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(1, ring.lineWidth * (1 - progress * 0.7));
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const p of particlesRef.current) {
        if (p.kind === 'smoke') continue;
        const t = p.life / p.maxLife;
        const alpha = Math.max(0, 1 - Math.pow(t, 1.55));
        ctx.globalAlpha = alpha;

        if (p.kind === 'plasma' || p.kind === 'nitroFlame') {
          const rad = p.size * (p.kind === 'nitroFlame' ? 1.15 - t * 0.35 : 1 + t * 0.9);
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(2, rad));
          g.addColorStop(0, `hsla(${p.hue}, ${p.saturation}%, 94%, ${alpha})`);
          g.addColorStop(0.5, `hsla(${p.hue}, ${p.saturation}%, ${p.lightness}%, ${alpha * 0.7})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(2, rad), 0, Math.PI * 2);
          ctx.fill();
        } else {
          if (p.trail.length > 1) {
            ctx.strokeStyle = `hsla(${p.hue}, ${p.saturation}%, ${p.lightness}%, ${alpha * 0.88})`;
            ctx.lineWidth = p.size * (p.kind === 'ember' ? 1.2 : 0.95);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p.trail[0].x, p.trail[0].y);
            for (let k = 1; k < p.trail.length; k++) {
              ctx.lineTo(p.trail[k].x, p.trail[k].y);
            }
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
          }

          ctx.fillStyle = `hsla(${p.hue}, 100%, 95%, ${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.68, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();

      const pendingCylinders = cylindersRef.current.some((c) => !c.fired);
      if (
        isNitroRef.current ||
        pendingCylinders ||
        particlesRef.current.length > 0 ||
        ringsRef.current.length > 0 ||
        flashAlphaRef.current > 0.01
      ) {
        animIdRef.current = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        animIdRef.current = null;
      }
    };

    animIdRef.current = requestAnimationFrame(step);
    return () => {
      if (animIdRef.current) {
        cancelAnimationFrame(animIdRef.current);
        animIdRef.current = null;
      }
    };
  }, [ignitionEvent, isNitro, containerRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-30"
    />
  );
};
