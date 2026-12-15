import { Fragment } from 'react';
import { qtyLabel } from '../meals/QuantityEditor';
import { ArrowLeftRight, Ban, Check, ChevronRight, Cookie, Minus, Plus, PartyPopper, RotateCcw, UtensilsCrossed } from 'lucide-react';
import type { FoodLogEntry, ISODate, MealSlot, PlannedMeal } from '../../types';
import { useData } from '../../store/AppStore';
import { getFood, getRecipe, SLOT_META, slotsOrdered } from '../../services/catalog';
import { logEntryMacros, plannedMealNutrition, replacingLog } from '../../services/nutrition';
import { servingsLabel } from '../../lib/format';
import { cx } from '../../components/ui/primitives';
import { MoreMenu } from '../../components/ui/Menu';
import { n0 } from '../../lib/format';
import { FreeMealCover, MacroInline, RecipeCover } from '../meals/RecipeBits';
import { useMealActions } from '../meals/useMealActions';
import { extrasLabel, recipeSubtitle, recipeTitle } from '../../services/recipeMeta';

const titleOf = (r: { title?: string; name: string } | undefined) => (r ? recipeTitle(r) : undefined);

interface Props {
  date: ISODate;
  meals: PlannedMeal[];
  onOpenRecipe: (m: PlannedMeal) => void;
  onSwap: (m: PlannedMeal) => void;
  onAddFood: (slot: MealSlot) => void;
  onEditLog: (e: FoodLogEntry) => void;
  /** añadir un picoteo (algo comido fuera de las comidas) */
  onAddSnack?: () => void;
}

/** Color de la barra de cada comida (como las asignaturas de un horario). */
export const SLOT_COLOR: Record<MealSlot, string> = {
  desayuno: '#3B82F6',
  mediamanana: '#8B5CF6',
  comida: '#E6202E',
  merienda: '#F5A70B',
  cena: '#22A35A',
};

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};
/** «PAUSA 3 H», «PAUSA 2 H 30 MIN»… entre una comida y la siguiente. */
export function gapLabel(from: string, to: string): string | null {
  const d = toMin(to) - toMin(from);
  if (!(d > 0)) return null;
  const h = Math.floor(d / 60);
  const m = d % 60;
  return `Pausa ${h ? `${h} h` : ''}${h && m ? ' ' : ''}${m ? `${m} min` : ''}`;
}

export function StatusNode({ meal, onToggle, size = 30 }: { meal: PlannedMeal; onToggle: () => void; size?: number }) {
  const done = meal.status === 'hecha';
  const skipped = meal.status === 'omitida';
  const name = titleOf(getRecipe({ customRecipes: [] }, meal.recipeId)) ?? meal.customName ?? SLOT_META[meal.slot].label;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={done}
      aria-label={done ? `Marcar ${name} como pendiente` : `Marcar ${name} como hecha`}
      className="press -m-[7px] flex shrink-0 items-center justify-center rounded-full p-[7px]"
    >
      <span
        key={meal.status}
        className={cx(
          'flex items-center justify-center rounded-full transition-colors',
          done ? 'anim-pop bg-accent text-accentInk' : skipped ? 'bg-surface2 text-ink3' : 'bg-surface text-transparent ring-2 ring-inset ring-line hover:ring-accent/60',
        )}
        style={{ width: size, height: size }}
      >
        {done ? <Check size={size * 0.56} strokeWidth={3} /> : skipped ? <Minus size={size * 0.5} strokeWidth={3} /> : null}
      </span>
    </button>
  );
}

export function MealTimeline({ date, meals, onOpenRecipe, onSwap, onAddFood, onEditLog, onAddSnack }: Props) {
  const data = useData();
  const { toggleDone, setStatus, setFree } = useMealActions();
  const slots = slotsOrdered(data.profile.mealSlots);

  return (
    <ol className="island overflow-hidden rounded-[28px] bg-surface py-1.5 shadow-card ring-1 ring-black/[0.03] dark:ring-white/[0.06]" data-meal-island>
      {slots.map((slot, i) => {
        const meal = meals.find((m) => m.slot === slot);
        const eaten = replacingLog(data, date, slot);
        const logs = data.log.filter((l) => l.date === date && l.slot === slot && !l.snack && l.id !== eaten?.id);
        const recipe = meal ? getRecipe(data, meal.recipeId) : undefined;
        const n = meal ? plannedMealNutrition(data, meal).macros : null;
        const time = data.profile.schedule[slot] ?? SLOT_META[slot].time;
        const prev = i > 0 ? data.profile.schedule[slots[i - 1]] ?? SLOT_META[slots[i - 1]].time : null;
        const gap = prev ? gapLabel(prev, time) : null;
        const done = !!eaten || meal?.status === 'hecha';
        const eatenKcal = eaten ? logEntryMacros(data, eaten)?.kcal ?? 0 : 0;
        return (
          <Fragment key={slot}>
          {i > 0 && <GapRow label={gap} />}
          <li className={cx('relative flex gap-3 px-3 py-2 transition-opacity sm:px-4', !eaten && meal?.status === 'omitida' && 'opacity-60')} data-slot={slot} data-slot-eaten={eaten ? '1' : undefined}>
            <span className={cx('my-1 w-[5px] shrink-0 rounded-full transition-opacity', !done && meal?.status === 'omitida' && 'opacity-40')} style={{ background: SLOT_COLOR[slot] }} aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 pl-1 pt-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="text-[12px] font-bold uppercase tracking-[0.08em] text-ink3">{SLOT_META[slot].label}</h3>
                  {eaten ? (
                    <span className="tabular inline-flex items-center gap-1 rounded-full bg-accentSoft px-2.5 py-0.5 text-[12px] font-semibold text-accent-deep" data-eaten-badge><Check size={13} strokeWidth={3} /> Comido · {n0(eatenKcal)} kcal</span>
                  ) : meal?.status === 'omitida' ? (
                    <span className="text-[12px] font-semibold text-ink3">Omitida</span>
                  ) : meal?.status === 'hecha' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accentSoft px-2.5 py-0.5 text-[12px] font-semibold text-accent-deep"><Check size={13} strokeWidth={3} /> Hecha</span>
                  ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="tabular text-[14px] font-semibold text-ink2">{time}</span>
                    {eaten ? (
                      <button type="button" onClick={() => onEditLog(eaten)} aria-label={`${SLOT_META[slot].label}: registrado lo que has comido`} className="press -m-[7px] flex shrink-0 items-center justify-center rounded-full p-[7px]" data-eaten-tick>
                        <span className="anim-pop flex h-[28px] w-[28px] items-center justify-center rounded-full bg-accent text-accentInk"><Check size={16} strokeWidth={3} /></span>
                      </button>
                    ) : meal ? (
                      <StatusNode meal={meal} onToggle={() => toggleDone(meal)} size={28} />
                    ) : (
                      <span className="block h-[28px] w-[28px] rounded-full border-2 border-dashed border-line" />
                    )}
                  </div>
                </div>

                {eaten ? (
                  <>
                    <button type="button" onClick={() => onEditLog(eaten)} className="mt-1 flex w-full items-center gap-3 rounded-[14px] p-1 text-left hover:bg-surface2/60" data-eaten-entry>
                      <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px] bg-accentSoft text-accent-deep" aria-hidden="true"><UtensilsCrossed size={22} strokeWidth={1.8} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-semibold leading-snug">{eaten.snapshot?.name ?? 'Lo que he comido'}</span>
                        <span className="tabular block text-[13px] leading-snug text-ink3">
                          {eaten.items!.length} {eaten.items!.length === 1 ? 'alimento' : 'alimentos'} · {n0(eatenKcal)} kcal
                        </span>
                      </span>
                      <ChevronRight size={18} className="shrink-0 text-ink3" />
                    </button>
                    {meal && !meal.free && (
                      <button type="button" data-open-recipe={meal.id} onClick={() => recipe && onOpenRecipe(meal)} disabled={!recipe} className="mb-1 mt-1.5 flex w-full items-center gap-2.5 rounded-[12px] border border-dashed border-line px-2.5 py-2 text-left" data-replaced-proposal>
                        <RecipeCover recipe={recipe} size={30} rounded="rounded-[9px]" className="opacity-60" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] font-semibold uppercase tracking-wide text-ink3">Propuesto · no se suma</span>
                          <span className="block truncate text-[14px] text-ink2 line-through decoration-ink3/50">{titleOf(recipe) ?? meal.customName ?? 'Plato sin receta'}</span>
                        </span>
                        {n && <span className="tabular shrink-0 text-[12px] text-ink3 line-through">{n0(n.kcal)} kcal</span>}
                      </button>
                    )}
                  </>
                ) : meal ? (
                  <div className="flex items-center gap-1">
                    {meal.free ? (
                      <div className="flex min-w-0 flex-1 items-center gap-3 p-1 pt-1.5" data-free-meal={meal.id}>
                        <FreeMealCover size={52} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[16px] font-semibold leading-snug">Comida libre</span>
                          <span className="block text-[13px] leading-snug text-ink3">Come lo que te apetezca. Si quieres contarlo, añade lo que comas.</span>
                        </span>
                      </div>
                    ) : (
                    <button type="button" data-open-recipe={meal.id} onClick={() => onOpenRecipe(meal)} className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px] p-1 pt-1.5 text-left hover:bg-surface2/60" disabled={!recipe}>
                      <RecipeCover recipe={recipe} size={52} />
                      <span className="min-w-0 flex-1">
                        <span className={cx('block text-[16px] font-semibold leading-snug', meal.status === 'omitida' && 'line-through')}>
                          {titleOf(recipe) ?? meal.customName ?? 'Plato sin receta'}
                        </span>
                        {recipe && recipeSubtitle(recipe) && <span className="block truncate text-[13px] leading-snug text-ink3">{recipeSubtitle(recipe)}</span>}
                        {extrasLabel(data, meal) && <span className="block truncate text-[13px] font-medium leading-snug text-accent-deep" data-meal-extras>{extrasLabel(data, meal)}</span>}
                        {n ? (
                          <MacroInline m={n} className="mt-0.5" />
                        ) : (
                          <span className="mt-0.5 block text-[13px] text-warn">Sin valores nutricionales verificados</span>
                        )}
                        {recipe && meal.portion !== 1 && <span className="text-[12px] text-ink3">Ración ×{String(meal.portion).replace('.', ',')}</span>}
                      </span>
                    </button>
                    )}
                    <MoreMenu
                      label={`Opciones de ${SLOT_META[slot].label.toLowerCase()}`}
                      items={[
                        { label: 'Cambiar plato', icon: <ArrowLeftRight size={18} />, onSelect: () => onSwap(meal) },
                        meal.free
                          ? { label: 'Volver al plato del plan', icon: <RotateCcw size={18} />, onSelect: () => setFree(meal, false) }
                          : { label: 'Comida libre', icon: <PartyPopper size={18} />, onSelect: () => setFree(meal, true) },
                        { label: 'Añadir alimento', icon: <Plus size={18} />, onSelect: () => onAddFood(slot) },
                        meal.status === 'omitida'
                          ? { label: 'Restaurar', icon: <RotateCcw size={18} />, onSelect: () => setStatus(meal, 'pendiente') }
                          : { label: 'Omitir esta comida', icon: <Ban size={18} />, onSelect: () => setStatus(meal, 'omitida') },
                      ]}
                    />
                  </div>
                ) : (
                  <p className="pb-1 pl-1 pt-1 text-[14px] text-ink2">Sin plato planificado.</p>
                )}

                {logs.length > 0 && (
                  <ul className="mt-1 border-t border-line/60 py-1 pl-1">
                    {logs.map((l) => {
                      const f = l.snapshot ? undefined : getFood(data, l.foodId);
                      const m = logEntryMacros(data, l);
                      return (
                        <li key={l.id}>
                          <button type="button" onClick={() => onEditLog(l)} className="flex min-h-[40px] w-full items-center justify-between gap-3 rounded-[8px] text-left text-[14px] hover:bg-surface2/60" data-log-entry={l.items ? 'puntual' : l.recipeId ? 'plato' : 'alimento'}>
                            <span className="min-w-0 truncate">
                              <span className="font-medium">{l.snapshot ? l.snapshot.name : f?.name ?? 'Alimento eliminado'}</span>
                              <span className="tabular text-ink3"> · {l.items ? `${l.items.length} ${l.items.length === 1 ? 'ingrediente' : 'ingredientes'}` : l.quick ? 'a mano' : l.snapshot ? servingsLabel(l.amount) : l.unit && l.quantity ? `${qtyLabel(l.quantity, l.unit)} · ${n0(l.amount)} ${f?.unit ?? ''}` : `${n0(l.amount)} ${f?.unit ?? ''}`}</span>
                            </span>
                            <span className="tabular shrink-0 text-ink2">{m ? `${n0(m.kcal)} kcal` : '—'}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="-ml-2 flex gap-1">
                  {meal && !eaten && (
                    <button type="button" onClick={() => onSwap(meal)} className="press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold text-accent hover:bg-accentSoft/60">
                      <ArrowLeftRight size={16} /> Cambiar<span className="hidden sm:inline">&nbsp;plato</span>
                    </button>
                  )}
                  <button type="button" onClick={() => onAddFood(slot)} className="press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold text-accent hover:bg-accentSoft/60">
                    <Plus size={16} /> <span className="sm:hidden">Alimento</span><span className="hidden sm:inline">Añadir alimento</span>
                  </button>
                </div>
            </div>
          </li>
          </Fragment>
        );
      })}
      {onAddSnack && <GapRow label="Fuera de horas" />}
      {onAddSnack && <SnackCard date={date} onAdd={onAddSnack} onEditLog={onEditLog} />}
    </ol>
  );
}

/**
 * Picoteo: lo que se come fuera de las comidas del día. Suma al total del día igual que
 * cualquier registro; aquí se ve aparte, con su total.
 */
function SnackCard({ date, onAdd, onEditLog }: { date: ISODate; onAdd: () => void; onEditLog: (e: FoodLogEntry) => void }) {
  const data = useData();
  const logs = data.log.filter((l) => l.date === date && l.snack).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const total = logs.reduce((a, l) => a + (logEntryMacros(data, l)?.kcal ?? 0), 0);
  return (
    <li className="relative flex gap-3 px-3 py-2 sm:px-4" data-snack-card>
      <span className="my-1 w-[5px] shrink-0 rounded-full bg-ink3/40" aria-hidden="true" />
      <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 pl-1 pt-1">
            <h3 className="text-[12px] font-bold uppercase tracking-[0.08em] text-ink3">Picoteo</h3>
            {logs.length > 0 ? <span className="tabular text-[14px] font-semibold text-ink2" data-snack-total>{n0(total)} kcal</span> : <Cookie size={18} className="text-ink3" aria-hidden="true" />}
          </div>
          {logs.length ? (
            <ul className="py-1 pl-1">
              {logs.map((l) => {
                const f = l.snapshot ? undefined : getFood(data, l.foodId);
                const m = logEntryMacros(data, l);
                return (
                  <li key={l.id}>
                    <button type="button" onClick={() => onEditLog(l)} className="flex min-h-[40px] w-full items-center justify-between gap-3 rounded-[8px] text-left text-[14px] hover:bg-surface2/60" data-snack-entry>
                      <span className="min-w-0 truncate">
                        <span className="font-medium">{l.snapshot ? l.snapshot.name : f?.name ?? 'Alimento eliminado'}</span>
                        <span className="tabular text-ink3"> · {l.items ? `${l.items.length} ${l.items.length === 1 ? 'ingrediente' : 'ingredientes'}` : l.quick ? 'a mano' : l.snapshot ? servingsLabel(l.amount) : l.unit && l.quantity ? `${qtyLabel(l.quantity, l.unit)} · ${n0(l.amount)} ${f?.unit ?? ''}` : `${n0(l.amount)} ${f?.unit ?? ''}`}</span>
                      </span>
                      <span className="tabular shrink-0 text-ink2">{m ? `${n0(m.kcal)} kcal` : '—'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="pb-1 pl-1 pt-1 text-[14px] text-ink2">¿Has comido algo fuera de las comidas? Anótalo aquí con sus calorías.</p>
          )}
          <div className="-ml-2 flex gap-1">
            <button type="button" onClick={onAdd} className="press inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[14px] font-semibold text-accent hover:bg-accentSoft/60" data-add-snack>
              <Plus size={16} /> Añadir picoteo
            </button>
          </div>
      </div>
    </li>
  );
}

/** Separador entre comidas, como «BREAK 15M» de un horario: «PAUSA 3 H». */
function GapRow({ label }: { label: string | null }) {
  return (
    <li role="presentation" className="flex items-center gap-3 px-5 py-1" data-gap>
      <span className="h-px flex-1 bg-line" />
      {label && <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink3">{label}</span>}
      <span className="h-px flex-1 bg-line" />
    </li>
  );
}
