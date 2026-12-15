import { navigate, type Route } from '../../lib/router';
import { cx } from '../ui/primitives';
import { MiniTabs } from './CompactBar';

const TABS: { route: Route; label: string }[] = [
  { route: 'recetas', label: 'Recetas' },
  { route: 'plan', label: 'Menú semanal' },
  { route: 'compra', label: 'Lista de la compra' },
];

/** Subsecciones de Cocina: recetas, menú semanal y lista de la compra. */
export function KitchenTabs({ active }: { active: Route }) {
  return (
    <nav aria-label="Secciones de Cocina" className="-mx-4 -mt-3 mb-5 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0" data-kitchen-tabs>
      {TABS.map((t) => (
        <a
          key={t.route}
          href={`#/${t.route}`}
          aria-current={active === t.route ? 'page' : undefined}
          data-kitchen-tab={t.route}
          onClick={(e) => {
            e.preventDefault();
            navigate(t.route);
            window.scrollTo({ top: 0 });
          }}
          className={cx(
            'press inline-flex h-9 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold transition-colors',
            active === t.route ? 'bg-ink text-bg' : 'bg-surface/90 text-ink2 ring-1 ring-line hover:text-ink',
          )}
        >
          {t.label}
        </a>
      ))}
    </nav>
  );
}

/** Las mismas subsecciones en pequeño, para la barra compacta al bajar. */
export function KitchenMiniTabs({ active }: { active: Route }) {
  return (
    <MiniTabs
      label="Secciones de Cocina"
      value={active}
      items={[{ value: 'recetas', label: 'Recetas' }, { value: 'plan', label: 'Menú' }, { value: 'compra', label: 'Compra' }]}
      onChange={(r) => {
        navigate(r);
        window.scrollTo({ top: 0 });
      }}
    />
  );
}
