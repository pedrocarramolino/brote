import { Apple, Cookie, UtensilsCrossed } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from '../../components/ui/primitives';

/** Accesos rápidos de registro en Inicio: lo más frecuente a un toque. */
export function QuickActions({ onMeal, onFood, onSnack }: { onMeal: () => void; onFood: () => void; onSnack: () => void }) {
  return (
    <div data-quick-actions>
      <p className="eyebrow mb-2 px-1">Registrar</p>
      <div className="grid grid-cols-[1.5fr_1fr_1fr] gap-2.5">
      <Tile primary icon={<UtensilsCrossed size={22} />} title="Hoy he comido…" sub="Varios alimentos" onClick={onMeal} data="meal" />
      <Tile icon={<Apple size={22} />} title="Un alimento" onClick={onFood} data="food" />
      <Tile icon={<Cookie size={22} />} title="Picoteo" onClick={onSnack} data="snack" />
      </div>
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
