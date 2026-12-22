import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx } from './primitives';

type Box = { x: number; y: number; w: number; h: number };

/** Última opción elegida de cada grupo que se vuelve a montar al navegar (p. ej. las pestañas de Cocina). */
const remembered = new Map<string, { value: string; at: number }>();
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Caja de un elemento respecto al grupo, sin contar transformaciones (así no afecta el scroll ni una animación). */
function boxOf(el: HTMLElement, group: HTMLElement): Box {
  let x = 0;
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== group) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

/**
 * «Lente» de un grupo de opciones: el fondo de la opción elegida es un único elemento que viaja
 * hasta la nueva, crece un poco por el camino y se asienta (mismo gesto que la barra de pestañas).
 *
 * Se pone como primer hijo del grupo (con la clase `lens-group`). Cada opción lleva `data-lens-item`
 * con su valor y su texto va en <LensLabel>, que queda por encima de la lente. Con `part` la lente
 * se ajusta a una parte de la opción (`data-lens-part`) en vez de a la opción entera.
 */
export function Lens({ value, className, part, memory }: { value: string; className?: string; part?: string; memory?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const anim = useRef<Animation | null>(null);
  const shown = useRef<string | null>(null);

  const place = (v: string): Box | null => {
    const el = ref.current;
    const group = el?.parentElement;
    if (!el || !group) return null;
    const item = [...group.querySelectorAll<HTMLElement>('[data-lens-item]')].find((i) => i.dataset.lensItem === v);
    const target = part ? item?.querySelector<HTMLElement>(`[data-lens-part="${part}"]`) : item;
    const b = target ? boxOf(target, group) : null;
    el.style.opacity = b && b.w ? '1' : '0';
    if (!b) return null;
    el.style.width = `${b.w}px`;
    el.style.height = `${b.h}px`;
    el.style.transform = `translate3d(${b.x}px,${b.y}px,0)`;
    return b;
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const group = el.parentElement;
    const prev = memory ? remembered.get(memory) : undefined;
    const from = shown.current ?? (prev && performance.now() - prev.at < 1500 ? prev.value : null);
    // de dónde sale: de donde se ve ahora mismo (si iba de camino) o de la opción anterior
    let start: Box | null = null;
    if (from !== null && from !== value && group) {
      if (shown.current !== null && anim.current?.playState === 'running') {
        const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
        start = { x: m.m41, y: m.m42, w: el.offsetWidth * m.m11, h: el.offsetHeight * m.m22 };
      } else {
        start = place(from);
      }
    }
    anim.current?.cancel();
    const to = place(value);
    shown.current = value;
    // si la fila se desplaza en horizontal, la opción elegida queda a la vista entera
    if (group && to && group.scrollWidth > group.clientWidth + 1) {
      group.scrollTo({ left: to.x + to.w / 2 - group.clientWidth / 2, behavior: start && !reducedMotion() ? 'smooth' : 'auto' });
    }
    if (start && to && start.w && to.w && !reducedMotion() && el.animate) {
      const dist = Math.hypot(to.x - start.x, to.y - start.y);
      const at = (b: Box, sx = b.w / to.w, sy = b.h / to.h) => `translate3d(${b.x}px,${b.y}px,0) scale(${sx},${sy})`;
      // a mitad de camino, algo más grande y centrada sobre su recorrido
      const w = ((start.w + to.w) / 2) * 1.12;
      const h = to.h * 1.07;
      const k = 0.6;
      const mid: Box = {
        x: start.x + start.w / 2 + (to.x + to.w / 2 - start.x - start.w / 2) * k - w / 2,
        y: start.y + start.h / 2 + (to.y + to.h / 2 - start.y - start.h / 2) * k - h / 2,
        w,
        h,
      };
      anim.current = el.animate([{ transform: at(start) }, { transform: at(mid), offset: 0.45 }, { transform: at(to) }], {
        duration: Math.min(340, 220 + dist * 0.4),
        easing: 'cubic-bezier(.3,.7,.2,1)',
      });
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  // al desmontarse el grupo (cambio de página) recuerda dónde estaba
  useLayoutEffect(
    () => () => {
      if (memory && shown.current !== null) remembered.set(memory, { value: shown.current, at: performance.now() });
    },
    [memory],
  );

  // si cambia el tamaño (giro, tipografía, opción que aparece…) se recoloca sin animar
  useLayoutEffect(() => {
    const group = ref.current?.parentElement;
    if (!group || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (shown.current !== null) place(shown.current);
    });
    ro.observe(group);
    group.querySelectorAll('[data-lens-item]').forEach((i) => ro.observe(i));
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <span ref={ref} className={cx('slide-lens', className)} aria-hidden="true" />;
}

/** Texto de una opción con lente: queda por encima de ella. */
export function LensLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('lens-label', className)}>{children}</span>;
}
