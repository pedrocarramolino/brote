import { useLayoutEffect, useRef } from 'react';
import { n0 } from '../../lib/format';
import { cx } from './primitives';

/**
 * Número cuyas cifras ruedan al cambiar: la nueva entra (desde abajo si sube, desde arriba si baja)
 * y la vieja sale, con un leve desenfoque y un pequeño escalonado. Solo se mueven las cifras que cambian.
 */
export function RollNumber({ value, className }: { value: number; className?: string }) {
  const text = n0(value);
  const prev = useRef({ value, text });
  const root = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const from = prev.current;
    prev.current = { value, text };
    const el = root.current;
    if (!el?.animate || from.text === text || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const dir = value >= from.value ? 1 : -1;
    const cells = [...el.querySelectorAll<HTMLElement>('[data-d]')];
    cells.forEach((cell, i) => {
      const old = from.text[from.text.length - cells.length + i];
      if (old === cell.textContent) return;
      const opts = { duration: 340, delay: i * 45, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' as const };
      cell.animate([{ transform: `translateY(${dir * 62}%)`, filter: 'blur(5px)', opacity: 0 }, { transform: 'none', filter: 'blur(0)', opacity: 1 }], opts);
      if (!old) return;
      const ghost = document.createElement('span');
      ghost.textContent = old;
      ghost.className = 'absolute';
      ghost.style.left = `${cell.offsetLeft}px`;
      ghost.style.top = `${cell.offsetTop}px`;
      el.appendChild(ghost);
      const a = ghost.animate([{ transform: 'none', filter: 'blur(0)', opacity: 1 }, { transform: `translateY(${-dir * 62}%)`, filter: 'blur(5px)', opacity: 0 }], { ...opts, duration: 240, fill: 'both' });
      a.onfinish = a.oncancel = () => ghost.remove();
    });
  }, [text, value]);

  return (
    <span className={cx('tabular relative inline-block whitespace-nowrap', className)}>
      <span className="sr-only">{text}</span>
      {/* las cifras viejas se añaden a mano a este nodo: React solo gestiona las suyas */}
      <span ref={root} aria-hidden="true" className="relative inline-block">
        {[...text].map((c, i) => <span key={text.length - i} data-d className="inline-block">{c}</span>)}
      </span>
    </span>
  );
}
