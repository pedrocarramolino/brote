import { useLayoutEffect, useRef, type PointerEvent as RPointerEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { navigate, type Route } from '../../lib/router';
import { cx } from '../ui/primitives';

export interface TabItem {
  route: Route;
  label: string;
  icon: LucideIcon;
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
/** Dónde acabaría el dedo con esta velocidad (px/s), con la deceleración del scroll de iOS. */
const project = (v: number, rate = 0.995) => ((v / 1000) * rate) / (1 - rate);
/** Posición y escala que tiene la lente en pantalla ahora mismo (aunque esté a mitad de una animación). */
function liveLens(el: HTMLElement) {
  const t = getComputedStyle(el).transform;
  if (!t || t === 'none') return { x: 0, sx: 1, sy: 1 };
  const m = new DOMMatrixReadOnly(t);
  return { x: m.m41, sx: Math.hypot(m.m11, m.m12), sy: Math.hypot(m.m21, m.m22) };
}
const tf = (x: number, sx = 1, sy = sx) => `translate3d(${x}px,0,0) scale(${sx},${sy})`;

/**
 * Barra de pestañas con «lente»: la píldora de la pestaña activa viaja hasta la nueva crecida y
 * más clara, como una gota de cristal, y se asienta. Se puede agarrar y arrastrar por la barra:
 * sigue al dedo y al soltar elige la pestaña hacia la que iba (con la inercia del gesto).
 * El icono de la pestaña que se activa hace un gesto propio (ver .tab-ico en index.css).
 */
export function TabBar({ items, active }: { items: TabItem[]; active: Route }) {
  const listRef = useRef<HTMLUListElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const anim = useRef<Animation | null>(null);
  const placed = useRef<Route | null>(null);
  const drag = useRef<{ id: number; x0: number; base: number; on: boolean; samples: { x: number; t: number }[] } | null>(null);
  const swallowClick = useRef(false);

  /** posición x (respecto a la lista) de la píldora de cada pestaña */
  const slotX = (r: Route) => {
    const list = listRef.current;
    const li = list?.querySelector<HTMLElement>(`[data-tab="${r}"]`);
    return li ? li.offsetLeft : 0;
  };
  const slotW = () => listRef.current?.querySelector<HTMLElement>('[data-tab]')?.offsetWidth ?? 0;

  const settleTo = (r: Route, opts: { from?: { x: number; sx: number; sy: number }; lens?: boolean } = {}) => {
    const lens = lensRef.current;
    if (!lens) return;
    const to = slotX(r);
    const from = opts.from ?? liveLens(lens);
    anim.current?.cancel();
    lens.style.transform = tf(to);
    lens.dataset.lens = '';
    if (reducedMotion() || (Math.abs(from.x - to) < 1 && from.sx === 1)) return;
    const dist = Math.abs(to - from.x);
    // cuanto más lejos viaja, más crece y más tarda (dentro de unos límites)
    const grow = Math.min(1.22, 1.1 + dist / 900);
    const ms = Math.min(620, 380 + dist * 0.6);
    const mid = from.x + (to - from.x) * 0.55;
    lens.dataset.lens = '1';
    anim.current = lens.animate(
      opts.lens
        ? [
            { transform: tf(from.x, from.sx, from.sy) },
            { transform: tf(to, 1.04, 0.97), offset: 0.7 },
            { transform: tf(to) },
          ]
        : [
            { transform: tf(from.x, from.sx, from.sy) },
            { transform: tf(mid, grow, grow * 0.94), offset: 0.45 },
            { transform: tf(to, 0.98, 1.02), offset: 0.82 },
            { transform: tf(to) },
          ],
      { duration: opts.lens ? 420 : ms, easing: 'cubic-bezier(.3,.7,.2,1)' },
    );
    anim.current.onfinish = () => {
      if (lensRef.current) lensRef.current.dataset.lens = '';
    };
  };

  // primera colocación sin animar; después, cada cambio de pestaña viaja
  useLayoutEffect(() => {
    if (placed.current === null) {
      const lens = lensRef.current;
      if (lens) lens.style.transform = tf(slotX(active));
    } else if (placed.current !== active && !drag.current?.on) {
      settleTo(active);
    }
    placed.current = active;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // si cambia el ancho (giro, teclado…), la lente vuelve a su sitio sin animar
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (drag.current?.on) return;
      anim.current?.cancel();
      if (lensRef.current) lensRef.current.style.transform = tf(slotX(placed.current ?? active));
    });
    ro.observe(list);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = (r: Route) => {
    navigate(r);
    window.scrollTo({ top: 0 });
  };

  // Arrastre de la lente (solo si se empieza sobre la pestaña activa, como en iOS)
  const onPointerDown = (e: RPointerEvent<HTMLUListElement>) => {
    if (e.button > 0) return;
    const onActive = (e.target as HTMLElement).closest('[data-tab]')?.getAttribute('data-tab') === active;
    if (!onActive || !lensRef.current) return;
    const cur = liveLens(lensRef.current);
    drag.current = { id: e.pointerId, x0: e.clientX, base: cur.x, on: false, samples: [{ x: e.clientX, t: e.timeStamp }] };
  };
  const onPointerMove = (e: RPointerEvent<HTMLUListElement>) => {
    const d = drag.current;
    const lens = lensRef.current;
    if (!d || d.id !== e.pointerId || !lens) return;
    if (!d.on) {
      if (Math.abs(e.clientX - d.x0) < 10) return; // un toque no es un arrastre
      d.on = true;
      d.x0 = e.clientX;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      anim.current?.cancel();
      lens.dataset.lens = '1';
    }
    const min = slotX(items[0].route);
    const max = slotX(items[items.length - 1].route);
    let x = d.base + e.clientX - d.x0;
    // resistencia en los extremos
    if (x < min) x = min - Math.sqrt(min - x) * 2.5;
    if (x > max) x = max + Math.sqrt(x - max) * 2.5;
    lens.style.transform = tf(x, 1.16, 1.1);
    d.samples.push({ x: e.clientX, t: e.timeStamp });
    while (d.samples.length > 2 && e.timeStamp - d.samples[0].t > 100) d.samples.shift();
  };
  const onPointerUp = (e: RPointerEvent<HTMLUListElement>) => {
    const d = drag.current;
    const lens = lensRef.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.on || !lens) return;
    swallowClick.current = true;
    window.setTimeout(() => (swallowClick.current = false), 0);
    const a = d.samples[0];
    const b = d.samples[d.samples.length - 1];
    const v = b.t > a.t && e.timeStamp - b.t < 80 ? ((b.x - a.x) / (b.t - a.t)) * 1000 : 0;
    const now = liveLens(lens);
    const w = slotW() + 4;
    const idx = Math.max(0, Math.min(items.length - 1, Math.round((now.x + project(v) - slotX(items[0].route)) / w)));
    const target = items[idx].route;
    settleTo(target, { from: now, lens: true });
    placed.current = target;
    if (target !== active) go(target);
  };

  return (
    <ul
      ref={listRef}
      className="tab-list material-bar relative mx-auto flex max-w-md items-stretch gap-1 rounded-[30px] p-1.5 shadow-float ring-1 ring-white/[0.08]"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <span ref={lensRef} className="tab-lens" aria-hidden="true" />
      {items.map(({ route: r, label, icon: Icon }) => {
        const on = active === r;
        return (
          <li key={r} className="relative z-[1] flex-1" data-tab={r}>
            <a
              href={`#/${r}`}
              aria-current={on ? 'page' : undefined}
              draggable={false}
              className={cx(
                'tab-link press flex h-[52px] select-none flex-col items-center justify-center gap-[3px] rounded-[24px] text-[11px] font-semibold tracking-[-0.01em]',
                !on && 'text-white/60 hover:text-white/80 contrast-more:text-white/90',
              )}
              onClick={(e) => {
                e.preventDefault();
                if (swallowClick.current) return;
                // la lente sale ya, antes de pintar la página nueva (corre en el compositor)
                if (r !== active) {
                  settleTo(r);
                  placed.current = r;
                }
                go(r);
              }}
            >
              <Icon key={on ? 'on' : 'off'} className="tab-ico" data-tab-ico={r} size={22} strokeWidth={on ? 2.3 : 1.9} />
              <span>{label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
