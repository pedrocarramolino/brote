import { useMemo, useState } from 'react';
import { Activity, ChevronLeft, ChevronRight, Flame, Footprints, Plus, Refrigerator, Scale } from 'lucide-react';
import type { FoodLogEntry, MealSlot, PlannedMeal, Recipe } from '../types';
import { PageHeader } from '../components/layout/AppShell';
import { Card, IconButton, ProgressBar, SectionTitle } from '../components/ui/primitives';
import { DemoBanner } from '../components/DemoBanner';
import { useData, useStore, useWeek } from '../store/AppStore';
import { useToday } from '../hooks/useToday';
import { reviewDue } from '../services/weeklyReview';
import { WeeklyReviewCard, WeeklyReviewSheet } from '../features/review/WeeklyReview';
import { addDays, formatDate, formatShort, formatWeekdayShort, greeting, startOfWeek, weekdayIndex } from '../lib/dates';
import { n0, n1 } from '../lib/format';
import { navigate } from '../lib/router';
import { getRecipe, SLOT_META, slotsOrdered } from '../services/catalog';
import { dayTotals } from '../services/nutrition';
import { NutritionSummary } from '../features/today/NutritionSummary';
import { MealTimeline } from '../features/today/MealTimeline';
import { HabitsCard } from '../features/today/HabitsCard';
import { RecipeSheet } from '../features/meals/RecipeSheet';
import { SwapSheet } from '../features/meals/SwapSheet';
import { LogFoodSheet } from '../features/log/LogFoodSheet';
import { DishEditor } from '../features/dishes/DishEditor';
import { MealEntrySheet, SaveMealAsDishSheet } from '../features/log/MealNowSheets';
import { QuickActions } from '../features/today/QuickActions';
import { RecommendedRail } from '../features/meals/RecommendedRail';
import { AddToPlanSheet } from '../features/meals/AddToPlanSheet';
import { nextSlot } from '../services/recommend';
import { PhotoLogSheet } from '../features/log/PhotoLogSheet';
import { StepsSheet } from '../features/activity/StepsSheet';
import { BurnSheet } from '../features/activity/BurnSheet';
import { burnProgress } from '../services/burn';

/** Comida que toca según la hora y los horarios del usuario. */
function currentSlot(slots: MealSlot[], schedule: Partial<Record<MealSlot, string>>): MealSlot {
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  let pick = slots[0];
  for (const s of slots) {
    const [h, m] = (schedule[s] ?? SLOT_META[s].time).split(':').map(Number);
    if (mins >= h * 60 + m - 45) pick = s;
  }
  return pick;
}

export function TodayPage({ dateParam }: { dateParam: string | null }) {
  const data = useData();
  const today = useToday();
  const { mutate } = useStore();
  const [reviewOpen, setReviewOpen] = useState(false);
  const due = reviewDue(data, today);
  const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;
  const isToday = date === today;
  const weekMeals = useWeek(startOfWeek(date));
  const meals = useMemo(() => weekMeals.filter((m) => m.date === date), [weekMeals, date]);
  const totals = dayTotals(data, date);
  const slots = slotsOrdered(data.profile.mealSlots);

  const [recipeMeal, setRecipeMeal] = useState<PlannedMeal | null>(null);
  const [swapMeal, setSwapMeal] = useState<PlannedMeal | null>(null);
  const [logSlot, setLogSlot] = useState<MealSlot | null>(null);
  const [snackOpen, setSnackOpen] = useState(false);
  const [editLog, setEditLog] = useState<FoodLogEntry | null>(null);
  const [creatingDish, setCreatingDish] = useState<MealSlot | null>(null);
  const [dishToLog, setDishToLog] = useState<{ id: string; slot: MealSlot } | null>(null);
  const dishRecipe = dishToLog ? getRecipe(data, dishToLog.id) ?? null : null;
  const [photoSlot, setPhotoSlot] = useState<MealSlot | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [burnOpen, setBurnOpen] = useState(false);
  // «Hoy he comido…»: nueva comida puntual, edición, desglose y «guardar como plato»
  const [mealNow, setMealNow] = useState<{ slot: MealSlot; entry?: FoodLogEntry } | null>(null);
  const [mealDetail, setMealDetail] = useState<FoodLogEntry | null>(null);
  const [saveDishFor, setSaveDishFor] = useState<string | null>(null);
  const openLog = (e: FoodLogEntry) => (e.items ? setMealDetail(e) : setEditLog(e));
  // recomendaciones: receta abierta y «añadir al menú»
  const [recOpen, setRecOpen] = useState<Recipe | null>(null);
  const [adding, setAdding] = useState<Recipe | null>(null);

  const liveRecipeMeal = recipeMeal ? meals.find((m) => m.id === recipeMeal.id) ?? recipeMeal : null;
  const liveSwapMeal = swapMeal ? meals.find((m) => m.id === swapMeal.id) ?? swapMeal : null;
  const defaultSlot = isToday ? currentSlot(slots, data.profile.schedule) : slots[0];

  const goDay = (d: string) => navigate('hoy', d === today ? undefined : { d });
  // la siguiente comida por hacer hoy (o la primera del día si se mira otro día)
  const recSlot = isToday ? nextSlot(data, date) : date > today ? slots[0] : defaultSlot;

  // Actividad
  const steps = data.steps.find((s) => s.date === date)?.steps;
  const burn = burnProgress(data, date);
  const planDay = data.activityPlan.find((p) => p.weekday === weekdayIndex(date));
  const sessionsToday = data.sessions.filter((s) => s.date === date);
  const lastWeight = [...data.weights].filter((w) => w.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0];

  return (
    <>
      <PageHeader
        eyebrow={
          <div className="mb-2 flex items-center gap-2" data-day-nav>
            <div className="inline-flex h-10 items-center rounded-full bg-surface p-1 shadow-card ring-1 ring-line/60">
              <button type="button" aria-label="Día anterior" className="press flex h-8 w-8 items-center justify-center rounded-full text-ink2 hover:bg-surface2" onClick={() => goDay(addDays(date, -1))}>
                <ChevronLeft size={18} />
              </button>
              <span aria-live="polite" className="min-w-[96px] px-1.5 text-center text-[14px] font-semibold text-ink" data-day-label>
                {isToday ? 'Hoy' : date === addDays(today, -1) ? 'Ayer' : date === addDays(today, 1) ? 'Mañana' : formatWeekdayShort(date).replace(/^./, (c) => c.toUpperCase())}
                <span className="font-medium text-ink3"> · {formatShort(date)}</span>
              </span>
              <button type="button" aria-label="Día siguiente" className="press flex h-8 w-8 items-center justify-center rounded-full text-ink2 hover:bg-surface2" onClick={() => goDay(addDays(date, 1))}>
                <ChevronRight size={18} />
              </button>
            </div>
            {!isToday && (
              <button type="button" className="press h-10 rounded-full bg-accentSoft px-3.5 text-[13px] font-semibold text-accent-deep" onClick={() => goDay(today)}>
                Volver a hoy
              </button>
            )}
          </div>
        }
        title={isToday ? `${greeting()}${data.profile.name ? ',' : ''}` : 'Resumen del'}
        accent={isToday ? data.profile.name || undefined : 'día'}
        actions={
          <>
            <IconButton label="Mi despensa: qué puedo cocinar" variant="secondary" onClick={() => navigate('recetas', { despensa: '1' })} data-open-pantry>
              <Refrigerator size={20} />
            </IconButton>
            <IconButton label="Crear un plato" variant="primary" onClick={() => setCreatingDish(defaultSlot)} data-create-dish-today>
              <Plus size={22} />
            </IconButton>
          </>
        }
      />

      <DemoBanner />

      {due && isToday && (
        <WeeklyReviewCard
          onStart={() => setReviewOpen(true)}
          onPostpone={() => mutate((d) => void (d.weeklyReview = { ...(d.weeklyReview ?? {}), postponedUntil: addDays(today, 1) }))}
        />
      )}

      <div className="grid grid-cols-1 gap-x-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <NutritionSummary totals={totals} targets={data.profile.targets} burn={{ ...burn, onOpen: () => setBurnOpen(true) }} />

          <div className="mt-4">
            <QuickActions onMeal={() => setMealNow({ slot: defaultSlot })} onFood={() => setLogSlot(defaultSlot)} onSnack={() => setSnackOpen(true)} />
          </div>

          {date >= today && (
            <div className="mt-9">
              <RecommendedRail date={date} slot={recSlot} onOpen={(r) => setRecOpen(r)} onSeeAll={() => navigate('recetas')} />
            </div>
          )}

          <SectionTitle
            action={
              <button type="button" className="press h-9 rounded-full px-3 text-[14px] font-semibold text-accent hover:bg-accentSoft/60" onClick={() => navigate('plan', { d: date })}>
                Ver semana
              </button>
            }
            kicker="Tu día"
          >
            Comidas del día
          </SectionTitle>
          <MealTimeline
            date={date}
            meals={meals}
            onOpenRecipe={setRecipeMeal}
            onSwap={setSwapMeal}
            onAddFood={(s) => setLogSlot(s)}
            onAddSnack={() => setSnackOpen(true)}
            onEditLog={openLog}
          />
        </div>

        <aside className="min-w-0 xl:pt-0">
          <div className="mt-7 xl:mt-0">
            <HabitsCard date={date} onSteps={() => setStepsOpen(true)} />
          </div>

          <SectionTitle>Actividad</SectionTitle>
          <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 xl:grid-cols-1">
            <Card as="div" className="p-0">
              <button type="button" onClick={() => setStepsOpen(true)} className="w-full rounded-xl2 p-4 text-left hover:bg-surface2/40">
                <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink2"><Footprints size={16} /> Pasos</div>
                {steps !== undefined ? (
                  <>
                    <p className="tabular text-[24px] font-bold leading-none">{n0(steps)}</p>
                    <p className="mb-2 mt-1 text-[13px] text-ink3">de {n0(data.profile.stepsTarget)}</p>
                    <ProgressBar value={steps} max={data.profile.stepsTarget} label="Pasos" height={5} />
                  </>
                ) : (
                  <p className="text-[15px] text-ink2">Sin registrar. <span className="font-semibold text-accent">Añadir</span></p>
                )}
              </button>
            </Card>
            <Card as="div" className="p-0">
              <button type="button" onClick={() => setBurnOpen(true)} className="w-full rounded-xl2 p-4 text-left hover:bg-surface2/40" data-burn-card>
                <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink2"><Flame size={16} /> Calorías quemadas</div>
                {burn.burned > 0 || burn.target ? (
                  <>
                    <p className="tabular text-[24px] font-bold leading-none">{n0(burn.burned)} <span className="text-[14px] font-semibold text-ink3">kcal</span></p>
                    <p className="mb-2 mt-1 text-[13px] text-ink3">{burn.target ? `de ${n0(burn.target)}` : burn.target === 0 ? 'objetivo cubierto con tu ingesta' : 'sin objetivo'}</p>
                    {burn.target ? (
                      <>
                        <ProgressBar value={burn.burned} max={burn.target} label="Calorías quemadas" height={5} />
                        <p className="tabular mt-1.5 text-[12px] text-ink3" data-burn-remaining>{burn.remaining ? `Faltan ${n0(burn.remaining)} kcal` : 'Objetivo cumplido'} · {burn.percent} %</p>
                      </>
                    ) : null}
                  </>
                ) : (
                  <p className="text-[15px] text-ink2">Sin registrar. <span className="font-semibold text-accent">Añadir</span></p>
                )}
              </button>
            </Card>
            <Card as="div" className="p-0">
              <button type="button" onClick={() => navigate('entreno')} className="w-full rounded-xl2 p-4 text-left hover:bg-surface2/40" data-today-train>
                <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink2"><Activity size={16} /> Entreno y actividad</div>
                {sessionsToday.length ? (
                  <>
                    <p className="text-[16px] font-bold leading-snug">{sessionsToday.map((s) => s.title).join(' · ')}</p>
                    <p className="mt-1 text-[13px] text-accent-deep">Completada · {sessionsToday.reduce((a, s) => a + s.minutes, 0)} min</p>
                  </>
                ) : planDay && planDay.type !== 'descanso' ? (
                  <>
                    <p className="text-[16px] font-bold leading-snug">{planDay.title}</p>
                    <p className="mt-1 text-[13px] text-ink3">Planificada · {planDay.minutes} min</p>
                  </>
                ) : (
                  <p className="text-[15px] text-ink2">Día de descanso. <span className="font-semibold text-accent">Entrenar</span></p>
                )}
              </button>
            </Card>
            <Card as="div" className="p-0 xs:col-span-2 xl:col-span-1">
              <button type="button" onClick={() => navigate('progreso')} className="flex w-full items-center gap-3 rounded-xl2 p-4 text-left hover:bg-surface2/40">
                <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-surface2 text-ink2"><Scale size={19} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-ink2">Peso más reciente</span>
                  {lastWeight ? (
                    <span className="tabular block text-[17px] font-bold">
                      {n1(lastWeight.kg)} kg <span className="text-[13px] font-medium text-ink3">· {formatDate(lastWeight.date)}</span>
                    </span>
                  ) : (
                    <span className="block text-[15px] text-ink2">Sin registros</span>
                  )}
                </span>
                <ChevronRight size={18} className="text-ink3" />
              </button>
            </Card>
          </div>

          <Card className="mt-3 p-0">
            <button type="button" onClick={() => navigate('recetas', { despensa: '1' })} className="flex w-full items-center gap-3 rounded-xl2 p-4 text-left hover:bg-surface2/40" data-pantry-card>
              <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-accentSoft text-accent-deep"><Refrigerator size={19} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">¿Qué puedo cocinar hoy?</span>
                <span className="block text-[13px] text-ink2">Recetas con lo que tienes en tu despensa</span>
              </span>
              <ChevronRight size={18} className="text-ink3" />
            </button>
          </Card>
        </aside>
      </div>

      <RecipeSheet
        recipe={liveRecipeMeal ? getRecipe(data, liveRecipeMeal.recipeId) : undefined}
        meal={liveRecipeMeal ?? undefined}
        open={!!liveRecipeMeal}
        onClose={() => setRecipeMeal(null)}
        onSwap={() => {
          setSwapMeal(liveRecipeMeal);
          setRecipeMeal(null);
        }}
      />
      <WeeklyReviewSheet open={reviewOpen} onClose={() => setReviewOpen(false)} today={today} />
      <SwapSheet meal={liveSwapMeal} open={!!liveSwapMeal} onClose={() => setSwapMeal(null)} />
      <LogFoodSheet
        open={!!logSlot || !!editLog || !!dishRecipe || snackOpen}
        snack={snackOpen}
        onClose={() => {
          setLogSlot(null);
          setSnackOpen(false);
          setEditLog(null);
          setDishToLog(null);
        }}
        date={date}
        slot={editLog?.slot ?? dishToLog?.slot ?? logSlot ?? defaultSlot}
        editEntry={editLog}
        initialDish={dishRecipe}
        onCreateDish={() => {
          setCreatingDish(logSlot ?? defaultSlot);
          setLogSlot(null);
        }}
        onOpenPhoto={() => {
          setPhotoSlot(logSlot ?? defaultSlot);
          setLogSlot(null);
        }}
      />
      <DishEditor
        open={!!creatingDish}
        onClose={() => setCreatingDish(null)}
        onSaved={(id) => setDishToLog({ id, slot: creatingDish ?? defaultSlot })}
      />
      <DishEditor
        mode="meal"
        open={!!mealNow}
        onClose={() => setMealNow(null)}
        mealDate={date}
        mealSlot={mealNow?.slot}
        mealEntry={mealNow?.entry ?? null}
        onSaveMealAsDish={(id) => setSaveDishFor(id)}
      />
      <MealEntrySheet
        entry={mealDetail}
        onClose={() => setMealDetail(null)}
        onEdit={(e) => { setMealDetail(null); setMealNow({ slot: e.slot, entry: e }); }}
        onSaveAsDish={(id) => { setMealDetail(null); setSaveDishFor(id); }}
      />
      <SaveMealAsDishSheet entryId={saveDishFor} onClose={() => setSaveDishFor(null)} />
      <RecipeSheet
        recipe={recOpen ?? undefined}
        open={!!recOpen}
        onClose={() => setRecOpen(null)}
        onAddToPlan={() => { setAdding(recOpen); setRecOpen(null); }}
        onLogDish={(r) => { setRecOpen(null); setDishToLog({ id: r.id, slot: recSlot }); }}
      />
      <AddToPlanSheet recipe={adding} open={!!adding} onClose={() => setAdding(null)} />
      <PhotoLogSheet open={!!photoSlot} onClose={() => setPhotoSlot(null)} date={date} slot={photoSlot ?? defaultSlot} />
      <StepsSheet open={stepsOpen} onClose={() => setStepsOpen(false)} date={date} />
      <BurnSheet open={burnOpen} onClose={() => setBurnOpen(false)} date={date} />
    </>
  );
}
