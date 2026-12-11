import type { AppData, ISODate, Macros, MealKind, MealSlot, Recipe } from '../types';
import { addDays } from '../lib/dates';
import { normalize } from '../lib/format';
import { allRecipes, getFood, getRecipe, SLOT_META, slotsOrdered } from './catalog';
import { addMacros, logEntryMacros, mealReplaced, plannedMealNutrition, plannedMealsFor, recipeFit, scaleMacros, ZERO } from './nutrition';
import { recipeMacros, recipeTitle } from './recipeMeta';
import { SLOT_SHARE } from './planner';
import { mealKindOf } from '../data/recipeLibrary/mealKind';

/**
 * Recomendaciones como las haría un nutricionista: para el momento del día, con lo que ya se ha
 * comido, el objetivo del usuario y una ración razonable. No intenta «cuadrar» todo lo que queda
 * en una sola comida ni propone cantidades extremas.
 */

/** Referencia general (Reglamento UE 1169/2011) cuando el usuario no tiene objetivo propio. */
const REFERENCE_KCAL = 2000;
/** La ración sugerida nunca se aleja más de esto de la receta. */
const PORTION_MIN = 0.75;
const PORTION_MAX = 1.25;

/** Comida o cena de una receta (las de la biblioteca ya vienen clasificadas; los platos propios se clasifican al vuelo). */
export function kindOf(r: Recipe): MealKind | undefined {
  if (r.mealKind) return r.mealKind;
  if (r.category !== 'comida' && r.category !== 'cena') return undefined;
  return mealKindOf(r);
}

/** Franja del momento según el horario del perfil (desde 45 min antes de cada comida). */
export function slotAt(data: AppData, now = new Date()): MealSlot {
  const slots = slotsOrdered(data.profile.mealSlots);
  const mins = now.getHours() * 60 + now.getMinutes();
  let pick = slots[0];
  for (const s of slots) {
    const [h, m] = (data.profile.schedule?.[s] ?? SLOT_META[s].time).split(':').map(Number);
    if (mins >= h * 60 + m - 45) pick = s;
  }
  return pick;
}

/** ¿Ya hay algo comido o registrado en esa franja? */
export function slotDone(data: AppData, date: ISODate, slot: MealSlot): boolean {
  if (data.log.some((l) => l.date === date && l.slot === slot && !l.snack)) return true;
  return plannedMealsFor(data, date).some((m) => m.slot === slot && m.status !== 'pendiente');
}

/** La siguiente comida por hacer: la del momento o, si ya está hecha, la siguiente del día. */
export function nextSlot(data: AppData, date: ISODate, now = new Date()): MealSlot {
  const slots = slotsOrdered(data.profile.mealSlots);
  const cur = slotAt(data, now);
  const from = slots.indexOf(cur);
  for (let i = Math.max(0, from); i < slots.length; i++) if (!slotDone(data, date, slots[i])) return slots[i];
  return cur;
}

export interface SlotBudget {
  slot: MealSlot;
  /** kcal razonables para esta comida (null si no hay objetivo ni referencia) */
  kcal: number;
  /** proteína orientativa para esta comida (g) */
  protein: number;
  /** lo comido hasta ahora en el día */
  consumed: Macros;
  /** objetivo diario usado y de dónde sale */
  dayKcal: number;
  fromProfile: boolean;
  /** kcal que quedan en el día (puede ser negativo: no se penaliza) */
  remaining: number;
  /** las comidas registradas hasta ahora llevan poca proteína */
  proteinShort: boolean;
}

function consumedIn(data: AppData, date: ISODate, slots: MealSlot[]): Macros {
  let m = ZERO;
  for (const l of data.log) if (l.date === date && slots.includes(l.slot)) m = addMacros(m, logEntryMacros(data, l) ?? ZERO);
  for (const p of plannedMealsFor(data, date)) if (p.status === 'hecha' && slots.includes(p.slot) && !mealReplaced(data, p)) m = addMacros(m, plannedMealNutrition(data, p).macros ?? ZERO);
  return m;
}

/**
 * Lo razonable para una comida: su parte del objetivo diario, corregida a medias según cómo va el día
 * (si hasta ahora se ha comido de más, se reduce algo; si de menos, se sube algo), siempre entre el 70 %
 * y el 120 % de lo habitual para esa comida.
 */
export function slotBudget(data: AppData, date: ISODate, slot: MealSlot): SlotBudget {
  const slots = slotsOrdered(data.profile.mealSlots);
  const shareTotal = slots.reduce((a, s) => a + SLOT_SHARE[s], 0) || 1;
  const fromProfile = !!data.profile.targets?.kcal;
  const dayKcal = data.profile.targets?.kcal ?? REFERENCE_KCAL;
  const dayProtein = data.profile.targets?.protein ?? (dayKcal * 0.2) / 4;
  const share = SLOT_SHARE[slot] / shareTotal;
  // solo cuentan las comidas anteriores con datos: si no se registró el desayuno, no se sabe si se comió
  const before = slots.slice(0, Math.max(0, slots.indexOf(slot))).filter((s) => slotDone(data, date, s));
  const shareBefore = before.reduce((a, s) => a + SLOT_SHARE[s], 0) / shareTotal;
  const consumedBefore = consumedIn(data, date, before);
  const consumed = consumedIn(data, date, slots);
  const nominal = dayKcal * share;
  const kcal = Math.min(nominal * 1.2, Math.max(nominal * 0.7, nominal - 0.5 * (consumedBefore.kcal - dayKcal * shareBefore)));
  const nominalP = dayProtein * share;
  const proteinBefore = dayProtein * shareBefore;
  const protein = Math.min(nominalP * 1.3, Math.max(nominalP * 0.8, nominalP + 0.5 * (proteinBefore - consumedBefore.protein)));
  return {
    slot, kcal: Math.round(kcal), protein: Math.round(protein), consumed, dayKcal, fromProfile, remaining: Math.round(dayKcal - consumed.kcal),
    proteinShort: before.length > 0 && consumedBefore.protein < proteinBefore * 0.7,
  };
}

export interface Recommendation {
  recipe: Recipe;
  /** ración sugerida (0,75–1,25) */
  portion: number;
  /** valores con esa ración */
  macros: Macros;
  score: number;
  /** motivos breves, en lenguaje claro */
  reasons: string[];
}

/** Recetas comidas (planificadas hechas o registradas como plato) en un día. */
function eatenRecipeIds(data: AppData, date: ISODate): string[] {
  const ids = plannedMealsFor(data, date).filter((m) => m.status === 'hecha' && m.recipeId && !mealReplaced(data, m)).map((m) => m.recipeId!);
  for (const l of data.log) if (l.date === date && l.recipeId) ids.push(l.recipeId);
  return ids;
}

/** Variación estable por día (las sugerencias no saltan al recargar, pero cambian de un día a otro). */
function dayJitter(date: ISODate, id: string): number {
  let h = 2166136261;
  for (const c of date + id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * Recetas recomendadas para una comida del día. Filtra por franja, alergias, dieta y alimentos que no
 * gustan; ordena por encaje con lo que queda del día, proteína, equilibrio, variedad y momento.
 */
export function recommend(data: AppData, date: ISODate, slot: MealSlot, limit = 10): Recommendation[] {
  const budget = slotBudget(data, date, slot);
  const today = eatenRecipeIds(data, date);
  const yesterday = new Set(eatenRecipeIds(data, addDays(date, -1)));
  const todayMains = new Set(today.map((id) => getRecipe(data, id)?.main).filter(Boolean));
  const plannedHere = new Set(plannedMealsFor(data, date).filter((m) => m.slot === slot && m.recipeId).map((m) => m.recipeId!));
  const favs = new Set(data.favorites.recipes);
  const likes = data.profile.likes.map((l) => normalize(l)).filter((l) => l.length > 2);
  const proteinShort = budget.proteinShort && (slot === 'comida' || slot === 'cena');

  const out: Recommendation[] = [];
  for (const r of allRecipes(data)) {
    if (!r.slots.includes(slot)) continue;
    if (!recipeFit(data, r, data.profile).ok) continue;
    const base = recipeMacros(data, r);
    if (!(base.kcal > 0)) continue;
    const ratio = budget.kcal / base.kcal;
    const portion = Math.min(PORTION_MAX, Math.max(PORTION_MIN, Math.round(ratio * 4) / 4));
    const m = scaleMacros(base, portion);
    const reasons: string[] = [];
    let score = dayJitter(date, r.id) * 4;

    // energía: cerca de lo razonable para esta comida, sin raciones extremas
    const fit = m.kcal / budget.kcal;
    score -= Math.abs(1 - fit) * 40;
    if (ratio < 0.6 || ratio > 1.7) score -= 25; // haría falta una ración absurda
    score -= Math.abs(1 - portion) * 12; // mejor la receta tal cual que muy ajustada
    if (Math.abs(1 - fit) <= 0.15) reasons.push(`≈ ${Math.round(m.kcal)} kcal: encaja con lo que te toca ahora`);

    // proteína y equilibrio de macros (porcentaje de la energía)
    const pPct = (m.protein * 4) / m.kcal;
    const fPct = (m.fat * 9) / m.kcal;
    if (slot === 'comida' || slot === 'cena') {
      score += (Math.min(m.protein, budget.protein) / Math.max(budget.protein, 1)) * 8; // suficiente, sin premiar el exceso
      if (pPct < 0.12) score -= 8;
      if (proteinShort && m.protein >= budget.protein) {
        score += 6;
        reasons.push(`Buena proteína (${Math.round(m.protein)} g) para lo que llevas hoy`);
      } else if (m.protein >= 30) reasons.push(`Rica en proteína (${Math.round(m.protein)} g)`);
    }
    if (fPct > 0.45) score -= 8;

    // momento del día: lo contundente a mediodía, lo ligero por la noche
    const kind = kindOf(r);
    if (slot === 'comida' && kind === 'comida') score += 3;
    if (slot === 'cena' && kind === 'cena') {
      score += 4;
      reasons.push('Ligera, apropiada para la noche');
    }

    // variedad: nada repetido hoy, poco de ayer, otro ingrediente principal que en lo ya comido
    if (today.includes(r.id)) score -= 100;
    if (yesterday.has(r.id)) score -= 25;
    if (todayMains.has(r.main)) score -= 10;
    else if (todayMains.size && (slot === 'comida' || slot === 'cena')) reasons.push('Distinta de lo que ya has comido hoy');

    // preferencias y plan del usuario
    if (plannedHere.has(r.id)) {
      score += 10;
      reasons.unshift('Es la que tienes en tu menú');
    }
    if (favs.has(r.id)) {
      score += 6;
      reasons.push('Está en tus favoritas');
    }
    if (likes.length && r.ingredients.some((i) => likes.some((l) => normalize(getFood(data, i.foodId)?.name ?? '').includes(l)))) score += 4;
    if (r.custom) score += 2;

    out.push({ recipe: r, portion, macros: m, score, reasons: reasons.slice(0, 2) });
  }
  return out.sort((a, b) => b.score - a.score || recipeTitle(a.recipe).localeCompare(recipeTitle(b.recipe), 'es')).slice(0, limit);
}
