import { useEffect, type RefObject } from 'react';

/**
 * Barra compacta que baja cuando la cabecera grande se va al hacer scroll (Inicio y el resto
 * de secciones). Un solo listener pasivo con requestAnimationFrame: escribe --p (0→1) en la
 * barra y --q (0→1, desvanecido de la cabecera) en la cabecera; solo se animan transform y
 * opacity. La barra está oculta (visibility: hidden) mientras no se ve, para no duplicar
 * botones ante lectores de pantalla.
 */
export function useCompactBar(
  headRef: RefObject<HTMLElement | null>,
  barRef: RefObject<HTMLElement | null>,
  opts: { lead?: number; range?: number; extra?: (y: number, h: number, on: boolean, bar: HTMLElement, head: HTMLElement) => void } = {},
  deps: unknown[] = [],
) {
  const { lead = 70, range = 60, extra } = opts;
  useEffect(() => {
    const bar = barRef.current;
    const head = headRef.current;
    if (!bar || !head) return;
    let raf = 0;
    let on = false;
    let visible = false;
    const update = () => {
      raf = 0;
      const h = head.offsetHeight;
      const y = window.scrollY;
      const p = Math.min(1, Math.max(0, (y - Math.max(8, h - lead)) / range));
      bar.style.setProperty('--p', p.toFixed(3));
      head.style.setProperty('--q', Math.min(1, Math.max(0, y / Math.max(1, h - 40))).toFixed(3));
      if (p > 0 !== visible) {
        visible = p > 0;
        bar.style.visibility = visible ? 'visible' : 'hidden';
      }
      if (p > 0.6 !== on) {
        on = p > 0.6;
        bar.dataset.on = on ? '1' : '';
      }
      extra?.(y, h, on, bar, head);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
      head.style.removeProperty('--q');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headRef, barRef, lead, range, ...deps]);
}
