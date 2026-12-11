import { useMemo } from 'react';
import { ChevronRight, Clock, Sparkles } from 'lucide-react';
import type { ISODate, MealSlot, Recipe } from '../../types';
import { useData } from '../../store/AppStore';
import { SLOT_META } from '../../services/catalog';
import { kindOf, recommend, slotBudget } from '../../services/recommend';
import { recipeTitle } from '../../services/recipeMeta';
import { MEAL_KIND_LABEL } from '../../data/recipeLibrary/mealKind';
import { n0 } from '../../lib/format';
import { RecipeCover } from './RecipeBits';

/**
 * Recetas recomendadas para una comida del día (motor nutricional de services/recommend.ts):
 * tarjetas grandes en carrusel con las calorías de la ración sugerida y el motivo.
 */
export function RecommendedRail({ date, slot, onOpen, onSeeAll, limit = 8, title }: {
  date: ISODate;
  slot: MealSlot;
  onOpen: (r: Recipe, portion: number) => void;
  onSeeAll?: () => void;
  limit?: number;
  title?: string;
}) {
  const data = useData();
  const recs = useMemo(() => recommend(data, date, slot, limit), [data, date, slot, limit]);
  const budget = useMemo(() => slotBudget(data, date, slot), [data, date, slot]);
  const label = SLOT_META[slot].label.toLowerCase();
  if (!recs.length) return null;
  return (
    <section aria-labelledby="rec-title" data-recommended={slot}>
      <p className="eyebrow mb-1 px-1">Cocina · recomendadas</p>
      <div className="mb-1 flex items-end justify-between gap-3 px-1">
        <h2 id="rec-title" className="text-[22px] font-bold tracking-[-0.02em] lg:text-[20px]">{title ?? `Para tu ${label}`}</h2>
        {onSeeAll && (
          <button type="button" onClick={onSeeAll} className="press inline-flex h-9 items-center gap-0.5 rounded-full px-3 text-[14px] font-semibold text-accent hover:bg-accentSoft/60">
            Ver más <ChevronRight size={16} />
          </button>
        )}
      </div>
      <p className="mb-3 flex items-center gap-1.5 px-1 text-[14px] text-ink2" data-rec-budget>
        <Sparkles size={15} className="shrink-0 text-accent" />
        <span>
          ≈ {n0(budget.kcal)} kcal razonables ahora
          {budget.fromProfile ? ` · te quedan ${n0(Math.max(0, budget.remaining))} kcal hoy` : ' · referencia general de 2.000 kcal'}
        </span>
      </p>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:px-0" data-no-swipe>
        {recs.map((r) => {
          const kind = kindOf(r.recipe);
          return (
            <button
              key={r.recipe.id}
              type="button"
              onClick={() => onOpen(r.recipe, r.portion)}
              className="press group w-[72%] max-w-[300px] shrink-0 snap-start overflow-hidden rounded-[24px] bg-surface text-left shadow-card ring-1 ring-black/[0.03] dark:ring-white/[0.06] xs:w-[62%] sm:w-[260px]"
              data-rec-card={r.recipe.id}
            >
              <div className="relative">
                <RecipeCover recipe={r.recipe} size="full" rounded="rounded-none" className="aspect-[4/3] w-full" />
                <span className="tabular absolute left-3 top-3 rounded-full bg-surface/90 px-2.5 py-1 text-[13px] font-bold text-ink shadow-soft backdrop-blur" data-rec-kcal>
                  {n0(r.macros.kcal)} kcal
                </span>
                {kind && (
                  <span className="absolute right-3 top-3 rounded-full bg-ink/75 px-2.5 py-1 text-[12px] font-semibold text-bg backdrop-blur">{MEAL_KIND_LABEL[kind]}</span>
                )}
              </div>
              <div className="p-4">
                <p className="line-clamp-2 text-[17px] font-bold leading-snug tracking-[-0.01em]">{recipeTitle(r.recipe)}</p>
                <p className="tabular mt-1 flex items-center gap-2 text-[13px] text-ink2">
                  <span className="inline-flex items-center gap-1"><Clock size={13} /> {r.recipe.minutes} min</span>
                  <span>· P {n0(r.macros.protein)} g</span>
                  {r.portion !== 1 && <span>· ración ×{String(r.portion).replace('.', ',')}</span>}
                </p>
                {r.reasons[0] && <p className="mt-2 line-clamp-2 text-[13px] leading-snug text-accent-deep" data-rec-reason>{r.reasons[0]}</p>}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
