import React, { useEffect, useRef } from 'react';

interface IgnitionEvent {
  id: number;
  origin?: { x: number; y: number };
}

interface Props {
  ignitionEvent: IgnitionEvent;
  isNitro: boolean;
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
  kind: 'spark' | 'ember' | 'plasma' | 'smoke';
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
  containerRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<SparkParticle[]>([]);
  const ringsRef = useRef<ShockwaveRing[]>([]);
  const cylindersRef = useRef<CylinderBlast[]>([]);
  const blastStartRef = useRef<number>(0);
  const flashAlphaRef = useRef<number>(0);
  const animIdRef = useRef<number | null>(null);
  const lastIdRef = useRef<number>(0);
  const originLocalRef = useRef<{ x: number; y: number }>({ x: 300, y: 120 });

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
    if (!ignitionEvent.id || ignitionEvent.id === lastIdRef.current) return;
    lastIdRef.current = ignitionEvent.id;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const dpr = canvas.width / Math.max(1, rect.width);

    let cx = canvas.width * 0.5;
    let cy = Math.min(canvas.height * 0.22, 160 * dpr);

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
    flashAlphaRef.current = 0.92;

    const particles = particlesRef.current;
    const rings = ringsRef.current;

    // 1. Expanding dual ignition shockwave rings
    rings.push(
      {
        x: cx,
        y: cy,
        radius: 10 * dpr,
        maxRadius: Math.max(canvas.width, canvas.height) * 0.42,
        life: 0,
        maxLife: 0.65,
        color: isNitro ? 'rgba(255, 68, 34, 0.95)' : 'rgba(251, 191, 36, 0.95)',
        lineWidth: 5 * dpr,
      },
      {
        x: cx,
        y: cy,
        radius: 6 * dpr,
        maxRadius: Math.max(canvas.width, canvas.height) * 0.58,
        life: 0,
        maxLife: 0.92,
        color: isNitro ? 'rgba(255, 210, 90, 0.8)' : 'rgba(0, 240, 255, 0.85)',
        lineWidth: 2.5 * dpr,
      }
    );

    // 2. Central high-velocity combustion sparks (initial crank burst)
    const initialSparkCount = 72;
    for (let i = 0; i < initialSparkCount; i++) {
      const angle = (i / initialSparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const speed = (220 + Math.random() * 580) * dpr;
      const isCyanCore = !isNitro && Math.random() < 0.28;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40 * dpr,
        size: (1.8 + Math.random() * 2.8) * dpr,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.62,
        hue: isCyanCore ? 190 : isNitro ? 8 + Math.random() * 28 : 24 + Math.random() * 30,
        saturation: 100,
        lightness: 58 + Math.random() * 34,
        drag: 0.94,
        gravity: 360 * dpr,
        kind: 'spark',
        trail: [],
      });
    }

    // 3. Swirling plasma core orbs
    for (let i = 0; i < 24; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (70 + Math.random() * 210) * dpr;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: (5 + Math.random() * 9) * dpr,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45,
        hue: isNitro ? 14 : Math.random() > 0.45 ? 40 : 192,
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
      const jetAngle = isLeftBank ? -Math.PI * 0.65 + bankRow * 0.18 : -Math.PI * 0.35 - bankRow * 0.18;
      return {
        delayMs: stepIdx * 52,
        fired: false,
        xOffset: spreadX,
        yOffset: bankY,
        angle: jetAngle,
        label: `C${cylNum}`,
      };
    });

    const spawnCylinderFire = (cyl: CylinderBlast) => {
      const ox = originLocalRef.current.x + cyl.xOffset;
      const oy = originLocalRef.current.y + cyl.yOffset;

      ringsRef.current.push({
        x: ox,
        y: oy,
        radius: 4 * dpr,
        maxRadius: 56 * dpr,
        life: 0,
        maxLife: 0.36,
        color: isNitro ? 'rgba(255, 90, 40, 0.85)' : 'rgba(251, 191, 36, 0.85)',
        lineWidth: 2 * dpr,
      });

      for (let k = 0; k < 18; k++) {
        const spread = cyl.angle + (Math.random() - 0.5) * 0.75;
        const speed = (180 + Math.random() * 440) * dpr;
        particlesRef.current.push({
          x: ox,
          y: oy,
          vx: Math.cos(spread) * speed,
          vy: Math.sin(spread) * speed,
          size: (1.5 + Math.random() * 2.5) * dpr,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.55,
          hue: Math.random() < 0.25 ? 192 : isNitro ? 10 + Math.random() * 24 : 28 + Math.random() * 26,
          saturation: 100,
          lightness: 60 + Math.random() * 32,
          drag: 0.93,
          gravity: 240 * dpr,
          kind: k % 4 === 0 ? 'ember' : 'spark',
          trail: [],
        });
      }
    };

    if (animIdRef.current) {
      cancelAnimationFrame(animIdRef.current);
      animIdRef.current = null;
    }

    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const elapsedMs = now - blastStartRef.current;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Fire staggered V8 cylinders
      for (const cyl of cylindersRef.current) {
        if (!cyl.fired && elapsedMs >= cyl.delayMs) {
          cyl.fired = true;
          spawnCylinderFire(cyl);
        }
      }

      // Flash bloom at ignition center
      if (flashAlphaRef.current > 0.01) {
        const { x: fx, y: fy } = originLocalRef.current;
        const grad = ctx.createRadialGradient(fx, fy, 0, fx, fy, 170 * dpr);
        grad.addColorStop(0, `rgba(255, 255, 235, ${flashAlphaRef.current})`);
        grad.addColorStop(
          0.35,
          isNitro
            ? `rgba(255, 70, 20, ${flashAlphaRef.current * 0.72})`
            : `rgba(251, 191, 36, ${flashAlphaRef.current * 0.65})`
        );
        grad.addColorStop(
          0.7,
          isNitro
            ? `rgba(220, 20, 60, ${flashAlphaRef.current * 0.25})`
            : `rgba(0, 240, 255, ${flashAlphaRef.current * 0.25})`
        );
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(fx, fy, 170 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        flashAlphaRef.current *= Math.pow(0.04, dt);
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Render shockwave rings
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

      // Render sparks, embers & plasma
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          particlesRef.current.splice(i, 1);
          continue;
        }

        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 5) p.trail.shift();

        const dragFactor = Math.pow(p.drag, dt * 60);
        p.vx *= dragFactor;
        p.vy = p.vy * dragFactor + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const t = p.life / p.maxLife;
        const alpha = Math.max(0, 1 - Math.pow(t, 1.6));

        ctx.globalAlpha = alpha;

        if (p.kind === 'plasma') {
          const rad = p.size * (1 + t * 0.9);
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
          g.addColorStop(0, `hsla(${p.hue}, ${p.saturation}%, 92%, ${alpha})`);
          g.addColorStop(0.5, `hsla(${p.hue}, ${p.saturation}%, ${p.lightness}%, ${alpha * 0.65})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Motion streak trail
          if (p.trail.length > 1) {
            ctx.strokeStyle = `hsla(${p.hue}, ${p.saturation}%, ${p.lightness}%, ${alpha * 0.85})`;
            ctx.lineWidth = p.size * (p.kind === 'ember' ? 1.15 : 0.95);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p.trail[0].x, p.trail[0].y);
            for (let k = 1; k < p.trail.length; k++) {
              ctx.lineTo(p.trail[k].x, p.trail[k].y);
            }
            ctx.lineTo(p.x, p.y);
            ctx.stroke();
          }

          // White-hot spark tip
          ctx.fillStyle = `hsla(${p.hue}, 100%, 94%, ${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();

      const pendingCylinders = cylindersRef.current.some((c) => !c.fired);
      if (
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
