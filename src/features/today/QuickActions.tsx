import { Apple, ChevronRight, Cookie, UtensilsCrossed } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '../../components/ui/primitives';

/** Accesos rápidos de registro en Inicio: lo más frecuente a un toque. */
export function QuickActions({ onMeal, onPlate, onFood, onSnack }: { onMeal: () => void; onPlate: () => void; onFood: () => void; onSnack: () => void }) {
  return (
    <div data-quick-actions>
      <p className="eyebrow mb-2 px-1">Registrar</p>
      <div className="grid grid-cols-[1.5fr_1fr_1fr] gap-2.5">
      <Tile primary icon={<UtensilsCrossed size={22} />} title="Hoy he comido…" sub="Varios alimentos" onClick={onMeal} data="meal" />
      <Tile icon={<Apple size={22} />} title="Un alimento" onClick={onFood} data="food" />
      <Tile icon={<Cookie size={22} />} title="Picoteo" onClick={onSnack} data="snack" />
      </div>
      <button type="button" onClick={onPlate} data-quick="plate" className="press mt-2.5 flex w-full items-center gap-3.5 rounded-[22px] bg-surface/90 p-3 pr-4 text-left text-ink shadow-card ring-1 ring-black/[0.03] dark:ring-white/[0.06]">
        <svg viewBox="0 0 200 200" className="plate-mini h-[52px] w-[52px] shrink-0" aria-hidden="true">
          <circle cx="100" cy="100" r="97" className="plate-mini-base" />
          <circle cx="100" cy="100" r="80" fill="none" strokeWidth="17" className="plate-track" />
          <circle cx="100" cy="100" r="80" fill="none" strokeWidth="17" strokeLinecap="round" pathLength={360} strokeDasharray="100 26 62 720" className="plate-arc" style={{ transform: 'rotate(-90deg)' }} />
        </svg>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold leading-tight tracking-[-0.01em]">Monta tu plato</span>
          <span className="block text-[12px] font-medium text-ink3">Sirve los alimentos y míralo llenarse</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-ink3" aria-hidden="true" />
      </button>
    </div>
  );
}

function Tile({ icon, title, sub, onClick, primary, data }: { icon: ReactNode; title: string; sub?: string; onClick: () => void; primary?: boolean; data: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-quick={data}
      className={cx(
        'press flex min-h-[96px] flex-col justify-between rounded-[22px] p-3.5 text-left shadow-card ring-1',
        primary ? 'btn-gradient ring-transparent' : 'bg-surface/90 text-ink ring-black/[0.03] dark:ring-white/[0.06]',
      )}
    >
      <span className={cx('flex h-10 w-10 items-center justify-center rounded-[14px]', primary ? 'bg-white/15' : 'bg-accentSoft text-accent-deep')}>{icon}</span>
      <span>
        <span className="block text-[15px] font-bold leading-tight tracking-[-0.01em]">{title}</span>
        {sub && <span className={cx('block text-[12px] font-medium', primary ? 'text-accentInk/80' : 'text-ink3')}>{sub}</span>}
      </span>
    </button>
  );
}
