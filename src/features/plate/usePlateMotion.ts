import { useCallback, useEffect, useMemo, useRef } from 'react';

/**
 * Movimiento de los alimentos de «Monta tu plato»: un muelle por alimento (posición, tamaño y altura
 * sobre el plato) en un único bucle de animación. Todo se puede interrumpir desde donde esté y hereda
 * la velocidad del dedo. Solo escribe `transform` y `opacity`.
 */
export interface Pose { x: number; y: number; s: number; lift: number }
interface Body extends Pose { vx: number; vy: number; vs: number; vl: number; to: Pose; held: boolean; onRest?: () => void }

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function usePlateMotion(size: () => number) {
  const bodies = useRef(new Map<string, Body>());
  const nodes = useRef(new Map<string, HTMLElement>());
  const raf = useRef(0);
  const last = useRef(0);
  const sizeRef = useRef(size);
  sizeRef.current = size;

  const paint = useCallback((id: string) => {
    const b = bodies.current.get(id);
    const n = nodes.current.get(id);
    if (!b || !n) return;
    const h = sizeRef.current() / 2;
    n.style.transform = `translate3d(${(b.x - h).toFixed(2)}px,${(b.y - h).toFixed(2)}px,0) scale(${(Math.max(0.01, b.s) * (1 + 0.09 * b.lift)).toFixed(4)})`;
    const sh = n.firstElementChild as HTMLElement | null;
    if (sh) {
      const l = Math.max(0, b.lift);
      sh.style.transform = `translate3d(0,${(3 + l * 20).toFixed(1)}%,0) scale(${(0.94 + l * 0.08).toFixed(3)})`;
      sh.style.opacity = (0.5 - l * 0.12).toFixed(3);
    }
  }, []);

  const tick = useCallback((now: number) => {
    const dt = Math.min(0.034, Math.max(0.001, (now - last.current) / 1000));
    last.current = now;
    let busy = false;
    const instant = reduced();
    const rested: (() => void)[] = [];
    for (const [id, b] of bodies.current) {
      const steps = 4;
      const h = dt / steps;
      // agarrado: la posición la marca el dedo; el tamaño y la altura siguen con su muelle
      if (instant) {
        if (!b.held) [b.x, b.y] = [b.to.x, b.to.y];
        [b.s, b.lift, b.vx, b.vy, b.vs, b.vl] = [b.to.s, b.to.lift, 0, 0, 0, 0];
      } else {
        for (let i = 0; i < steps; i++) {
          if (!b.held) {
            b.vx += (230 * (b.to.x - b.x) - 25 * b.vx) * h;
            b.vy += (230 * (b.to.y - b.y) - 25 * b.vy) * h;
            b.x += b.vx * h;
            b.y += b.vy * h;
          }
          b.vs += (340 * (b.to.s - b.s) - 27 * b.vs) * h;
          b.s += b.vs * h;
          b.vl += (260 * (b.to.lift - b.lift) - 26 * b.vl) * h;
          b.lift += b.vl * h;
        }
      }
      const rest =
        (b.held || (Math.hypot(b.to.x - b.x, b.to.y - b.y) < 0.25 && Math.hypot(b.vx, b.vy) < 6)) &&
        Math.abs(b.to.s - b.s) < 0.003 && Math.abs(b.vs) < 0.04 && Math.abs(b.to.lift - b.lift) < 0.005 && Math.abs(b.vl) < 0.05;
      if (rest) {
        if (!b.held) [b.x, b.y] = [b.to.x, b.to.y];
        [b.s, b.lift, b.vx, b.vy, b.vs, b.vl] = [b.to.s, b.to.lift, 0, 0, 0, 0];
        if (!b.held && b.onRest) {
          rested.push(b.onRest);
          b.onRest = undefined;
        }
      } else busy = true;
      paint(id);
    }
    raf.current = busy ? requestAnimationFrame(tick) : 0;
    rested.forEach((f) => f());
  }, [paint]);

  const wake = useCallback(() => {
    if (raf.current) return;
    last.current = performance.now();
    raf.current = requestAnimationFrame(tick);
  }, [tick]);

  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
  }, []);

  return useMemo(() => ({
    has: (id: string) => bodies.current.has(id),
    pose: (id: string): Pose | undefined => bodies.current.get(id),
    node: (id: string, el: HTMLElement | null) => {
      if (el) {
        nodes.current.set(id, el);
        paint(id);
      } else nodes.current.delete(id);
    },
    /** crea el alimento donde nace (la bandeja) si aún no existe */
    spawn: (id: string, at: Pose) => {
      if (!bodies.current.has(id)) bodies.current.set(id, { ...at, vx: 0, vy: 0, vs: 0, vl: 0, to: { ...at }, held: false });
      paint(id);
    },
    /** lo lleva a un sitio con muelle; `v` = velocidad heredada del dedo (px/s) */
    send: (id: string, to: Pose, opts: { v?: [number, number]; onRest?: () => void; snap?: boolean } = {}) => {
      const b = bodies.current.get(id);
      if (!b) return;
      b.to = { ...to };
      b.held = false;
      b.onRest = opts.onRest;
      if (opts.v) [b.vx, b.vy] = opts.v;
      if (opts.snap) {
        Object.assign(b, to, { vx: 0, vy: 0, vs: 0, vl: 0 });
        paint(id);
      }
      wake();
    },
    /** agarrado con el dedo: sigue 1:1 mientras crece y se levanta */
    hold: (id: string, x: number, y: number, s: number) => {
      const b = bodies.current.get(id);
      if (!b) return;
      Object.assign(b, { x, y, vx: 0, vy: 0, held: true, onRest: undefined });
      b.to = { x, y, s, lift: 1 };
      paint(id);
      wake();
    },
    isHeld: (id: string) => !!bodies.current.get(id)?.held,
    drop: (id: string) => void bodies.current.delete(id),
    clear: () => bodies.current.clear(),
  }), [paint, wake]);
}
