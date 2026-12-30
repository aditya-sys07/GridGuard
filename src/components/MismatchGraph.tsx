import { useCallback, useEffect, useRef } from 'react';
import { GRID, MismatchPoint, fmt } from '../utils/gridLogic';

interface MismatchGraphProps {
  history: MismatchPoint[];
  simTime: number;
}

export function MismatchGraph({ history, simTime }: MismatchGraphProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dataRef = useRef({ history, simTime });
  const pulsePhaseRef = useRef(0);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const { history: pts, simTime: curTime } = dataRef.current;
    const padL = 48;
    const padR = 64;
    const padT = 18;
    const padB = 26;
    const xMax = GRID.WINDOW_SECONDS;

    let maxObserved = 6;
    let minObserved = -1.5;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].delta > maxObserved - 0.5) maxObserved = Math.ceil(pts[i].delta + 0.8);
      if (pts[i].delta < minObserved + 0.4) minObserved = Math.floor(pts[i].delta - 0.8);
    }
    const yMax = Math.max(6, maxObserved);
    const yMin = Math.min(-1.5, minObserved);

    const X = (tOffset: number) => padL + (tOffset / xMax) * (w - padL - padR);
    const Y = (v: number) => padT + ((yMax - v) / (yMax - yMin)) * (h - padT - padB);

    // Tolerance band fill
    ctx.fillStyle = 'rgba(60, 174, 132, 0.14)';
    ctx.fillRect(padL, Y(GRID.TOL), w - padL - padR, Y(-GRID.TOL) - Y(GRID.TOL));

    // Tolerance dashed bounds
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(14, 128, 88, 0.52)';
    ctx.lineWidth = 1;
    [GRID.TOL, -GRID.TOL].forEach((bound) => {
      ctx.beginPath();
      ctx.moveTo(padL, Y(bound));
      ctx.lineTo(w - padR, Y(bound));
      ctx.stroke();
    });
    ctx.restore();

    // Grid lines & Y labels
    ctx.strokeStyle = '#e4ece9';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#537174';
    ctx.font = '500 11px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = 'right';
    const step = yMax - yMin > 10 ? 2 : 1;
    for (let v = Math.ceil(yMin); v <= Math.floor(yMax); v += step) {
      const y = Y(v);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(`${v} A`, padL - 8, y + 4);
    }

    // Zero baseline
    ctx.strokeStyle = '#92a9a5';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(padL, Y(0));
    ctx.lineTo(w - padR, Y(0));
    ctx.stroke();

    // X labels
    const t0 = Math.max(0, curTime - xMax);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#537174';
    for (let s = 0; s <= xMax; s += 10) {
      const tt = t0 + s;
      if (tt > curTime + 0.001) break;
      ctx.fillText(`${fmt(tt, 0)}s`, X(tt - t0), h - 7);
    }

    if (pts.length === 0) return;

    const last = pts[pts.length - 1];
    const breach = Math.abs(last.delta) > GRID.TOL;

    // Soft vertical gradient area fill underneath trace
    if (pts.length >= 2) {
      const grad = ctx.createLinearGradient(0, padT, 0, Y(0));
      if (breach) {
        grad.addColorStop(0, 'rgba(214, 69, 69, 0.24)');
        grad.addColorStop(1, 'rgba(214, 69, 69, 0.02)');
      } else {
        grad.addColorStop(0, 'rgba(10, 125, 116, 0.16)');
        grad.addColorStop(1, 'rgba(10, 125, 116, 0.01)');
      }
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const x2 = X(p.t - t0);
        const y2 = Y(Math.max(yMin, Math.min(yMax, p.delta)));
        if (idx === 0) ctx.moveTo(x2, y2);
        else ctx.lineTo(x2, y2);
      });
      ctx.lineTo(X(last.t - t0), Y(0));
      ctx.lineTo(X(pts[0].t - t0), Y(0));
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // Continuous teal trace
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#0a7d74';
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const x2 = X(p.t - t0);
      const y2 = Y(Math.max(yMin, Math.min(yMax, p.delta)));
      if (idx === 0) ctx.moveTo(x2, y2);
      else ctx.lineTo(x2, y2);
    });
    ctx.stroke();

    // Red attack segments with soft halo glow
    ctx.save();
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = 'rgba(214, 69, 69, 0.2)';
    ctx.beginPath();
    let inAttackGlow = false;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const above = Math.abs(p.delta) > GRID.TOL;
      const x = X(p.t - t0);
      const y = Y(Math.max(yMin, Math.min(yMax, p.delta)));
      if (above && !inAttackGlow) {
        ctx.moveTo(x, y);
        inAttackGlow = true;
      } else if (above) {
        ctx.lineTo(x, y);
      } else {
        inAttackGlow = false;
      }
    }
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#d64545';
    ctx.beginPath();
    let inAttack = false;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const above = Math.abs(p.delta) > GRID.TOL;
      const x = X(p.t - t0);
      const y = Y(Math.max(yMin, Math.min(yMax, p.delta)));
      if (above && !inAttack) {
        ctx.moveTo(x, y);
        inAttack = true;
      } else if (above) {
        ctx.lineTo(x, y);
      } else {
        inAttack = false;
      }
    }
    ctx.stroke();
    ctx.restore();

    // Single gentle live beacon ring at endpoint
    const lx = X(last.t - t0);
    const ly = Y(Math.max(yMin, Math.min(yMax, last.delta)));
    const ripple = (pulsePhaseRef.current % 1 + 1) % 1;
    ctx.beginPath();
    ctx.arc(lx, ly, 5 + ripple * 11, 0, Math.PI * 2);
    ctx.strokeStyle = breach
      ? `rgba(214, 69, 69, ${(0.55 * (1 - ripple)).toFixed(3)})`
      : `rgba(10, 125, 116, ${(0.45 * (1 - ripple)).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(lx, ly, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = breach ? '#d64545' : '#0a7d74';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // Crisp live value badge anchored next to endpoint
    const label = `${last.delta >= 0 ? '+' : ''}${fmt(last.delta)} A`;
    ctx.font = '600 11px "IBM Plex Mono", ui-monospace, monospace';
    const bw = ctx.measureText(label).width + 12;
    const bh = 20;
    const bx = Math.min(w - bw - 4, lx + 9);
    const by = Math.max(4, Math.min(h - padB - bh - 2, ly - bh / 2));
    ctx.fillStyle = breach ? '#c9302c' : '#093f41';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 5);
    ctx.fill();
    ctx.fillStyle = breach ? '#fff5f5' : '#d8ff9e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [draw]);

  // Smooth gentle beacon ripple synchronized via low-overhead interval
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const timer = window.setInterval(() => {
      pulsePhaseRef.current = (pulsePhaseRef.current + 0.06) % 1;
      draw();
    }, 65);
    return () => window.clearInterval(timer);
  }, [draw]);

  useEffect(() => {
    dataRef.current = { history, simTime };
    draw();
  }, [history, simTime, draw]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="mismatch-graph-canvas"
      aria-label="Live graph of feeder minus sum of house meter currents over the last 60 simulated seconds"
      className="block h-[220px] w-full"
    />
  );
}
