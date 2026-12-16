import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton, cx } from './primitives';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** acción en la cabecera, a la derecha del título */
  headerAction?: ReactNode;
  size?: 'md' | 'lg';
  /** altura fija (no crece ni encoge con el contenido): para buscadores, así nada salta al escribir */
  fill?: boolean;
}

let openCount = 0;

/** Desplazamiento vertical que tiene la hoja en pantalla ahora mismo (aunque esté a mitad de una animación). */
function liveY(el: HTMLElement) {
  const t = getComputedStyle(el).transform;
  return !t || t === 'none' ? 0 : new DOMMatrixReadOnly(t).m42;
}
/** Resistencia progresiva al pasar del tope (como iOS): cuanto más se estira, menos sigue al dedo. */
function rubberband(over: number, dim: number, c = 0.55) {
  return (over * dim * c) / (dim + c * Math.abs(over));
}
/** Dónde acabaría la hoja si se soltara con esta velocidad (px/s), con la deceleración del scroll de iOS. */
function project(v: number, rate = 0.998) {
  return ((v / 1000) * rate) / (1 - rate);
}
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const isDesktop = () => window.matchMedia?.('(min-width: 768px)').matches ?? false;
/** curva sin rebote (amortiguamiento crítico) para volver a su sitio */
const SETTLE = 'cubic-bezier(.2,.9,.25,1)';
/** curva de salida: arranca a ~2,3× la velocidad media, así hereda la velocidad del dedo */
const EXIT = 'cubic-bezier(.3,.7,.4,1)';

/**
 * Hoja modal: en móvil sube desde abajo y se cierra arrastrando el asa o la cabecera hacia abajo
 * (con inercia: un gesto rápido basta) y sale por donde entró;
 * en tableta y escritorio se presenta centrada. Escape, fondo y botón cierran.
 */
export function Sheet({ open, onClose, title, subtitle, children, footer, headerAction, size = 'md', fill = false }: SheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const grab = useRef<{ id: number; y0: number; base: number; on: boolean; samples: { y: number; t: number }[] } | null>(null);
  // onClose suele ser una función nueva en cada render: se guarda en una referencia para que el
  // efecto de foco NO se repita con cada pulsación (eso quitaba el foco al campo y cerraba el teclado en iPhone)
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  /** Coloca la hoja (y oscurece el fondo en proporción) sin animar, o animando desde donde esté. */
  const place = useCallback((y: number, ms = 0, ease = SETTLE) => {
    const p = panelRef.current;
    if (!p) return;
    const tr = ms ? `${ms}ms ${ease}` : 'none';
    p.style.transition = ms ? `transform ${tr}` : 'none';
    p.style.transform = `translate3d(0,${y}px,0)`;
    const b = backdropRef.current;
    if (b) {
      b.style.transition = ms ? `opacity ${tr}` : 'none';
      b.style.opacity = String(Math.min(1, Math.max(0, 1 - y / (p.offsetHeight || 1))));
    }
  }, []);

  /**
   * Cierre pedido desde la propia hoja (X, fondo, Escape o arrastre): sale por el mismo camino
   * por el que entró (hacia abajo en móvil) y después avisa. `v` = velocidad del dedo al soltar.
   */
  const requestClose = useCallback((v = 0) => {
    const p = panelRef.current;
    if (closing.current) return;
    if (!p || reducedMotion()) {
      onCloseRef.current();
      return;
    }
    closing.current = true;
    grab.current = null;
    p.style.animation = 'none';
    if (p.parentElement) p.parentElement.style.pointerEvents = 'none';
    let ms = 180;
    if (isDesktop()) {
      p.style.transition = 'transform 180ms ease, opacity 180ms ease';
      p.style.transform = 'translate3d(0,12px,0) scale(.98)';
      p.style.opacity = '0';
      const b = backdropRef.current;
      if (b) {
        b.style.transition = 'opacity 180ms ease';
        b.style.opacity = '0';
      }
    } else {
      const h = p.offsetHeight;
      const rest = Math.max(1, h - liveY(p));
      ms = v > 0 ? Math.min(340, Math.max(150, ((rest / v) * 1000 * 0.7) / 0.3)) : 280;
      place(h + 12, ms, EXIT);
    }
    window.setTimeout(() => {
      onCloseRef.current();
      // si quien la abrió no la cierra (p. ej. pide confirmación), vuelve a su sitio
      window.setTimeout(() => {
        if (!closing.current || !panelRef.current?.isConnected) return;
        closing.current = false;
        const el = panelRef.current;
        if (el.parentElement) el.parentElement.style.pointerEvents = '';
        el.style.opacity = '';
        place(0, 320);
      }, 160);
    }, ms);
  }, [place]);
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    if (!open) return;
    closing.current = false;
    grab.current = null;
    lastFocus.current = document.activeElement as HTMLElement;
    openCount++;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => {
      const el = panelRef.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panelRef.current;
      el?.focus({ preventScroll: true });
    }, 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        requestCloseRef.current();
      }
      if (e.key === 'Tab' && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]),[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      openCount--;
      if (openCount <= 0) document.body.style.overflow = '';
      lastFocus.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  // Arrastre del asa y la cabecera (solo móvil): sigue al dedo 1:1, se puede agarrar a mitad de
  // animación, resiste hacia arriba y al soltar decide con la velocidad (proyección del impulso).
  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const p = panelRef.current;
    if (!p || closing.current || e.button > 0 || isDesktop()) return;
    if ((e.target as HTMLElement).closest('button,a,input,select,textarea,[role="button"]')) return;
    const cur = liveY(p);
    p.style.animation = 'none';
    grab.current = { id: e.pointerId, y0: e.clientY, base: cur, on: cur !== 0, samples: [{ y: e.clientY, t: e.timeStamp }] };
    if (cur !== 0) {
      place(cur);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = grab.current;
    const p = panelRef.current;
    if (!g || g.id !== e.pointerId || !p) return;
    if (!g.on) {
      if (Math.abs(e.clientY - g.y0) < 8) return; // un toque no es un arrastre
      g.on = true;
      g.y0 = e.clientY;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    const raw = g.base + e.clientY - g.y0;
    place(raw < 0 ? -rubberband(-raw, p.offsetHeight) : raw);
    g.samples.push({ y: e.clientY, t: e.timeStamp });
    while (g.samples.length > 2 && e.timeStamp - g.samples[0].t > 100) g.samples.shift();
  };
  const onPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const g = grab.current;
    const p = panelRef.current;
    if (!g || g.id !== e.pointerId || !p) return;
    grab.current = null;
    if (!g.on) return;
    const a = g.samples[0];
    const b = g.samples[g.samples.length - 1];
    const dt = b.t - a.t;
    const v = dt > 0 && e.timeStamp - b.t < 80 ? ((b.y - a.y) / dt) * 1000 : 0;
    const y = liveY(p);
    if (y + project(v) > p.offsetHeight * 0.45 && v > -200) {
      requestClose(Math.max(0, v));
    } else {
      place(0, 360);
      window.setTimeout(() => {
        if (grab.current || closing.current || !panelRef.current) return;
        panelRef.current.style.transform = '';
        panelRef.current.style.transition = '';
      }, 380);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <div ref={backdropRef} className="anim-fade absolute inset-0 bg-black/35" onClick={() => requestClose()} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cx(
          'anim-sheet md:anim-pop-in relative flex max-h-[min(92dvh,calc(100dvh-env(safe-area-inset-top)-10px))] w-full flex-col overflow-hidden rounded-t-[22px] bg-surface shadow-float focus:outline-none md:max-h-[86vh] md:rounded-[22px]',
          size === 'lg' ? 'md:max-w-2xl' : 'md:max-w-lg',
          fill && 'h-[min(92dvh,calc(100dvh-env(safe-area-inset-top)-10px))] md:h-[86vh]',
        )}
      >
        <div
          className="shrink-0 touch-none select-none md:touch-auto md:select-auto"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          data-sheet-grab
        >
        <div className="flex cursor-grab justify-center pb-1 pt-2 md:hidden" aria-hidden="true">
          <span className="h-[5px] w-9 rounded-full bg-line" />
        </div>
        <header className="flex items-start gap-2 px-5 pb-3 pt-1 md:pt-5">
          <div className="min-w-0 flex-1 pt-1.5">
            <h2 id={titleId} className="text-[20px] font-bold leading-tight tracking-tight">{title}</h2>
            {subtitle && <div className="mt-1 text-[14px] text-ink2">{subtitle}</div>}
          </div>
          {headerAction}
          <IconButton label="Cerrar" onClick={() => requestClose()} variant="secondary" className="!h-9 !w-9">
            <X size={18} />
          </IconButton>
        </header>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && <div className="safe-bottom border-t border-line/70 bg-surface px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
