import { useEffect, useRef } from 'react';
import { ArrowRight, Presentation, ShieldCheck, Zap } from 'lucide-react';

interface LandingScreenProps {
  onEnter: () => void;
  onStartSteps: () => void;
}

interface EnergyNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}

interface BurstSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
}

interface ShockRing {
  x: number;
  y: number;
  age: number;
  life: number;
  maxR: number;
  color: string;
}

/**
 * High-energy animated landing page showcased before entering the clean,
 * teacher-friendly 3D GridGuard simulator.
 */
export function LandingScreen({ onEnter, onStartSteps }: LandingScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = window.innerWidth;
    let h = window.innerHeight;
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const nodes: EnergyNode[] = Array.from({ length: 52 }, (_, i) => ({
      x: ((i * 173) % 100) * (w / 100),
      y: ((i * 97) % 100) * (h / 100),
      vx: ((i % 2 === 0 ? 1 : -1) * (18 + (i % 6) * 8)),
      vy: ((i % 3 === 0 ? 1 : -1) * (14 + (i % 5) * 6)),
      r: 2.0 + (i % 3) * 1.1,
      phase: i * 0.55,
    }));

    const sparks: BurstSpark[] = [];
    const rings: ShockRing[] = [];
    const pointer = { x: w * 0.5, y: h * 0.5, active: false };
    const palette = ['#5ff5da', '#baf382', '#10b981', '#ffffff', '#ffcb6b'];

    const spawnBurst = (cx: number, cy: number, count = 26) => {
      rings.push(
        { x: cx, y: cy, age: 0, life: 0.72, maxR: 120, color: '95, 245, 218' },
        { x: cx, y: cy, age: 0, life: 0.5, maxR: 72, color: '186, 243, 130' },
      );
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
        const speed = 120 + Math.random() * 280;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          age: 0,
          life: 0.55 + Math.random() * 0.4,
          size: 2.4 + Math.random() * 3.4,
          color: palette[i % palette.length],
        });
      }
      if (sparks.length > 200) sparks.splice(0, sparks.length - 200);
    };

    const drawBolt = (x1: number, y1: number, x2: number, y2: number, alpha: number, lw = 1.6) => {
      ctx.strokeStyle = `rgba(95, 245, 218, ${alpha.toFixed(3)})`;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      const segs = 5;
      for (let s = 1; s < segs; s++) {
        const t = s / segs;
        ctx.lineTo(
          x1 + (x2 - x1) * t + (Math.random() - 0.5) * 20,
          y1 + (y2 - y1) * t + (Math.random() - 0.5) * 20,
        );
      }
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    const onMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };
    const onDown = (e: PointerEvent) => {
      spawnBurst(e.clientX, e.clientY);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });

    // Trigger an opening electric welcome burst centered behind the hero title
    let autoBurstTimer = 0.25;
    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      elapsed += dt;

      autoBurstTimer -= dt;
      if (autoBurstTimer <= 0) {
        autoBurstTimer = 2.1;
        spawnBurst(
          w * 0.5 + Math.cos(elapsed * 1.1) * Math.min(260, w * 0.22),
          h * 0.48 + Math.sin(elapsed * 0.9) * Math.min(130, h * 0.14),
          18,
        );
      }

      ctx.clearRect(0, 0, w, h);

      // Update nodes
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx * dt;
        n.y += n.vy * dt;
        if (n.x < 0 || n.x > w) n.vx *= -1;
        if (n.y < 0 || n.y > h) n.vy *= -1;
        n.x = Math.max(0, Math.min(w, n.x));
        n.y = Math.max(0, Math.min(h, n.y));
      }

      // Constellation web + crackling cursor lightning
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 155) {
            const alpha = (1 - d / 155) * 0.28;
            ctx.strokeStyle = `rgba(95, 245, 218, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        if (pointer.active) {
          const pd = Math.hypot(a.x - pointer.x, a.y - pointer.y);
          if (pd < 210) {
            drawBolt(a.x, a.y, pointer.x, pointer.y, (1 - pd / 210) * 0.72, 1.5);
          }
        }
        const glow = 0.5 + 0.5 * Math.sin(elapsed * 3.5 + a.phase);
        ctx.fillStyle = `rgba(186, 243, 130, ${(0.35 + glow * 0.55).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Periodic arcing power pulse shooting across the top/bottom sky
      if (Math.sin(elapsed * 4.5) > 0.72) {
        drawBolt(0, h * 0.18, w * 0.42, h * 0.36, 0.38, 2.2);
        drawBolt(w, h * 0.8, w * 0.58, h * 0.62, 0.38, 2.2);
      }

      // Expanding rings
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.age += dt;
        const t = r.age / r.life;
        if (t >= 1) {
          rings.splice(i, 1);
          continue;
        }
        const eased = 1 - Math.pow(1 - t, 3);
        ctx.strokeStyle = `rgba(${r.color}, ${((1 - t) * 0.75).toFixed(3)})`;
        ctx.lineWidth = 3.2 * (1 - t) + 0.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 12 + eased * r.maxR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Flying electric sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.age += dt;
        const t = sp.age / sp.life;
        if (t >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        sp.vx *= 0.96;
        sp.vy *= 0.96;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = sp.color;
        ctx.translate(sp.x, sp.y);
        ctx.rotate(elapsed * 12 + i);
        const s = sp.size * (1 - t * 0.5);
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
    };
  }, []);

  return (
    <div className="gg-landing relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#06181e] px-6 py-12 text-[#ecfff6]">
      {/* Moving glowing cyber aurora blobs */}
      <div className="gg-land-orb gg-land-orb-1" aria-hidden="true" />
      <div className="gg-land-orb gg-land-orb-2" aria-hidden="true" />
      <div className="gg-land-orb gg-land-orb-3" aria-hidden="true" />

      {/* Perspective scrolling cyber grid floor */}
      <div className="gg-land-floor" aria-hidden="true" />

      {/* Live interactive constellation, lightning & firework burst canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Massive rotating concentric energy radar rings centered behind title */}
      <div className="gg-land-rings pointer-events-none" aria-hidden="true">
        <div className="gg-land-ring gg-land-ring-1" />
        <div className="gg-land-ring gg-land-ring-2" />
        <div className="gg-land-ring gg-land-ring-3" />
        <div className="gg-land-sweep" />
      </div>

      {/* Main hero content */}
      <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center text-center">
        <div className="gg-land-pop inline-flex items-center gap-2 rounded-full border border-[#5ff5da]/45 bg-[#0b333a]/80 px-4 py-1.5 text-xs font-bold tracking-wider uppercase text-[#baf382]">
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Interactive 3D Power Grid Simulation</span>
        </div>

        <div className="gg-land-pop gg-land-delay-1 mt-6 flex items-center justify-center gap-4">
          <span className="gg-land-icon inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0e7a72] to-[#083b3d] text-[#baf382] shadow-[0_0_45px_rgba(95,245,218,0.45)] sm:h-20 sm:w-20">
            <Zap className="h-9 w-9 sm:h-11 sm:w-11" aria-hidden="true" />
          </span>
          <h1 className="gg-land-title text-[clamp(3.2rem,9vw,6.2rem)] leading-none font-extrabold tracking-tight">
            GridGuard
          </h1>
        </div>

        <p className="gg-land-pop gg-land-delay-2 mt-5 max-w-2xl text-[clamp(1.05rem,2.2vw,1.35rem)] leading-relaxed text-[#bce2de]">
          Watch how <span className="font-bold text-[#baf382]">Kirchhoff&apos;s Current Law</span>{' '}
          instantly catches a cyber-attack on a smart mini power grid — presented cleanly in 3D for
          the classroom.
        </p>

        {/* Action buttons */}
        <div className="gg-land-pop gg-land-delay-3 mt-9 flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={onEnter}
            className="gg-land-cta inline-flex items-center gap-2.5 rounded-2xl bg-[#baf382] px-8 py-4 text-base font-extrabold text-[#072e31] shadow-[0_0_40px_rgba(186,243,130,0.45)] transition-transform hover:scale-105 active:scale-98"
          >
            <span>Launch 3D Demo</span>
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onStartSteps}
            className="inline-flex items-center gap-2.5 rounded-2xl border border-[#5ff5da]/50 bg-[#0b333a]/75 px-7 py-4 text-base font-bold text-[#e6fff7] backdrop-blur-xs transition-all hover:scale-105 hover:border-[#baf382] hover:bg-[#104750]"
          >
            <Presentation className="h-5 w-5 text-[#baf382]" aria-hidden="true" />
            <span>Start Guided Steps</span>
          </button>
        </div>

        {/* Simple 3-concept teacher preview strip */}
        <div className="gg-land-pop gg-land-delay-4 mt-12 grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/15 bg-[#0a2a31]/75 px-4 py-3.5 text-left backdrop-blur-xs">
            <div className="font-mono text-sm font-bold text-[#baf382]">I_feeder = Σ I_houses</div>
            <p className="mt-1 text-xs leading-relaxed text-[#a8cfcc]">
              Total incoming current must match the four house meters combined.
            </p>
          </div>
          <div className="rounded-xl border border-white/15 bg-[#0a2a31]/75 px-4 py-3.5 text-left backdrop-blur-xs">
            <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-[#5ff5da]">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Find the Liar</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#a8cfcc]">
              Comparing each meter against V / R isolates the compromised house.
            </p>
          </div>
          <div className="rounded-xl border border-white/15 bg-[#0a2a31]/75 px-4 py-3.5 text-left backdrop-blur-xs">
            <div className="font-mono text-sm font-bold text-[#ffcf7a]">Physics Backup</div>
            <p className="mt-1 text-xs leading-relaxed text-[#a8cfcc]">
              Fake shutdowns are blocked and billing stays accurate at Rs. 8/kWh.
            </p>
          </div>
        </div>
      </div>

      <p className="relative z-10 mt-10 text-xs text-[#6da5a3]">
        Move or click anywhere on the landing screen for live electric arcs
      </p>
    </div>
  );
}
