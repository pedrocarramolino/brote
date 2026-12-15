import { useEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ISODate } from '../../types';
import { addDays, fromISO, startOfWeek, weekDates } from '../../lib/dates';
import { cx } from '../../components/ui/primitives';

const LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/**
 * Cabecera compacta de Hoy al hacer scroll (como el horario del vídeo de referencia):
 * cuando la cabecera grande se va, baja una isla con el día y la semana en pequeño, y de ella
 * «gotea» la próxima comida con un rebote elástico. El progreso (--p) se calcula en un solo
 * listener pasivo con requestAnimationFrame y solo mueve transform y opacity.
 */
export function CompactDayBar({ headRef, date, today, label, onPick, next }: {
  headRef: RefObject<HTMLElement | null>;
  date: ISODate;
  today: ISODate;
  label: string;
  onPick: (d: ISODate) => void;
  next?: { name: string; time: string; color: string; onOpen: () => void } | null;
}) {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    const head = headRef.current;
    if (!bar || !head) return;
    let raf = 0;
    let on = false;
    let drip = false;
    let visible = false;
    const update = () => {
      raf = 0;
      const h = head.offsetHeight;
      const y = window.scrollY;
      const p = Math.min(1, Math.max(0, (y - (h - 150)) / 90));
      bar.style.setProperty('--p', p.toFixed(3));
      head.style.setProperty('--q', Math.min(1, Math.max(0, y / Math.max(1, h - 60))).toFixed(3));
      if (p > 0 !== visible) {
        visible = p > 0;
        bar.style.visibility = visible ? 'visible' : 'hidden';
      }
      if (p > 0.6 !== on) {
        on = p > 0.6;
        bar.dataset.on = on ? '1' : '';
      }
      // la gota sale cuando «Próxima comida» (justo debajo de la cabecera) ya se ha ido
      const band = head.nextElementSibling?.hasAttribute('data-next-meal') ? (head.nextElementSibling as HTMLElement).offsetHeight : 0;
      const d = on && y > h + band - 70;
      if (d !== drip) {
        drip = d;
        bar.dataset.drip = d ? '1' : '';
      }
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
  }, [headRef]);

  const days = weekDates(startOfWeek(date));

  return createPortal(
    <div ref={barRef} className="compact-bar lg:hidden" style={{ visibility: 'hidden' }} data-compact-bar>
      <div className="island compact-bar-island">
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Ver el día previo" className="btn-orb press flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink" onClick={() => onPick(addDays(date, -1))}>
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-[64px] text-center text-[14px] font-bold leading-tight">{label}</span>
          <button type="button" aria-label="Ver el día próximo" className="btn-orb press flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink" onClick={() => onPick(addDays(date, 1))}>
            <ChevronRight size={16} />
          </button>
          <div className="ml-auto flex items-center gap-0.5" role="group" aria-label="Semana">
            {days.map((d, i) => {
              const sel = d === date;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onPick(d)}
                  aria-label={`${LETTERS[i]} ${fromISO(d).getDate()}`}
                  aria-pressed={sel}
                  className={cx(
                    'tabular flex h-8 w-[26px] flex-col items-center justify-center rounded-[10px] text-[12px] font-bold leading-none',
                    sel ? 'bg-[rgb(var(--pick))] text-white' : d === today ? 'text-[rgb(var(--pick))]' : 'text-ink2',
                  )}
                >
                  <span className="text-[8px] uppercase opacity-80">{LETTERS[i]}</span>
                  <span className="mt-0.5">{fromISO(d).getDate()}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {next && (
        <div className="compact-drip island" data-compact-next>
          <button type="button" onClick={next.onOpen} className="press inline-flex max-w-[70vw] items-center gap-2 rounded-full bg-[rgb(var(--spot))] py-1.5 pl-2.5 pr-3 text-[13px] font-bold text-[#141414]">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: next.color }} aria-hidden="true" />
            <span className="truncate">{next.name}</span>
            <span className="tabular shrink-0 font-semibold opacity-70">{next.time}</span>
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}

