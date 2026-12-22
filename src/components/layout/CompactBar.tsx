import { useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp } from 'lucide-react';
import { useCompactBar } from '../../hooks/useCompactBar';
import { Lens, LensLabel } from '../ui/Lens';
import { cx } from '../ui/primitives';

/** Lo que «gotea» de la barra compacta: etiqueta amarilla con un dato útil de la sección. */
export interface CompactDrip {
  label: string;
  meta?: string;
  /** punto de color a la izquierda (como el de cada comida en Inicio) */
  color?: string;
  icon?: ReactNode;
  onClick: () => void;
}

/**
 * Barra compacta de cada sección, con el mismo despliegue que la de Inicio: cuando la cabecera
 * se va al bajar, baja una isla del color de la cabecera (tapa la zona de la hora) con los
 * controles de la sección en pequeño, y de ella «gotea» con rebote elástico un dato útil.
 */
export function CompactBar({ headRef, title, children, drip }: { headRef: RefObject<HTMLElement | null>; title?: string; children?: ReactNode; drip?: CompactDrip | null }) {
  const barRef = useRef<HTMLDivElement>(null);
  useCompactBar(headRef, barRef, {
    extra: (y, h, on, bar) => {
      const d = on && y > h + 30;
      if ((bar.dataset.drip === '1') !== d) bar.dataset.drip = d ? '1' : '';
    },
  });
  const top = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  return createPortal(
    <div ref={barRef} className="compact-bar lg:hidden" style={{ visibility: 'hidden' }} data-compact-bar>
      <div className="island compact-bar-island">
        <div className="flex min-h-9 items-center gap-2">
          {children ?? (
            <button type="button" onClick={top} className="min-w-0 flex-1 truncate text-left text-[17px] font-bold tracking-[-0.01em]" data-compact-title>
              {title}
            </button>
          )}
          <button type="button" onClick={top} aria-label="Volver arriba" className="btn-orb press flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink">
            <ArrowUp size={16} />
          </button>
        </div>
      </div>
      {drip && (
        <div className="compact-drip island" data-compact-next>
          <button type="button" onClick={drip.onClick} className="press inline-flex max-w-[70vw] items-center gap-2 rounded-full bg-[rgb(var(--spot))] py-1.5 pl-2.5 pr-3 text-[13px] font-bold text-[#141414]">
            {drip.icon ?? (drip.color && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: drip.color }} aria-hidden="true" />)}
            <span className="truncate">{drip.label}</span>
            {drip.meta && <span className="tabular shrink-0 font-semibold opacity-70">{drip.meta}</span>}
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Pestañas en pequeño para la barra compacta (Cocina, Progreso, Entreno…). */
export function MiniTabs<T extends string>({ items, value, onChange, label }: { items: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="lens-group no-scrollbar -my-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-1" role="group" aria-label={`${label} (barra compacta)`}>
      <Lens value={value} memory={`mini:${label}`} className="rounded-full bg-ink" />
      {items.map((t) => (
        <button
          key={t.value}
          type="button"
          data-lens-item={t.value}
          onClick={() => onChange(t.value)}
          aria-current={value === t.value ? 'page' : undefined}
          className={cx('press h-8 shrink-0 rounded-full px-3 text-[13px] font-semibold', value === t.value ? 'text-[rgb(var(--head))]' : 'bg-surface2 text-ink2')}
        >
          <LensLabel>{t.label}</LensLabel>
        </button>
      ))}
    </div>
  );
}
