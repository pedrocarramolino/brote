import type { AppData, DishIngredient, FoodLogEntry, ISODate, Macros, MealSlot, Recipe } from '../types';
import { uid } from '../lib/format';
import { getFood } from './catalog';
import { addMacros, scaleMacros, ZERO } from './nutrition';
import { emptyDraft, saveDish, toBaseAmount, type DishDraft } from './dishes';

/**
 * «Hoy he comido…»: registrar una comida puntual con varios ingredientes SIN crear un plato.
 * Queda como un único registro del día con sus ingredientes; solo si el usuario lo pide se
 * guarda además como plato en «Mis platos» (y nunca dos veces).
 */

export interface MealDraftResult {
  entry: FoodLogEntry;
  /** ingredientes que no se han podido calcular (sin cantidad válida o sin datos) */
  invalid: string[];
}

/** Nombre automático: «Arroz, pollo y tomate» (o el que escriba el usuario). */
export function mealName(data: Pick<AppData, 'customFoods'>, items: DishIngredient[], name?: string): string {
  const n = name?.trim();
  if (n) return n.slice(0, 80);
  // los alimentos principales por cantidad (sin aceite, sal ni condimentos de pocos gramos)
  const main = items.filter((i) => i.quantity > 0 && !(i.unit === 'g' || i.unit === 'ml' ? i.quantity < 15 : false));
  const ordered = (main.length ? main : items).slice().sort((a, b) => b.quantity * (b.unit === 'g' || b.unit === 'ml' ? 1 : 50) - a.quantity * (a.unit === 'g' || a.unit === 'ml' ? 1 : 50));
  const names = ordered.map((i) => getFood(data, i.foodId)?.name).filter((x): x is string => !!x).map((x) => x.replace(/\s*\(.*?\)\s*/g, '').split(',')[0].trim()).map((x, i) => (i === 0 ? x : x.charAt(0).toLowerCase() + x.slice(1)));
  if (!names.length) return 'Lo que he comido';
  const shown = names.slice(0, 3);
  const text = shown.length > 1 ? `${shown.slice(0, -1).join(', ')} y ${shown[shown.length - 1]}` : shown[0];
  return (names.length > 3 ? `${text} y más` : text).slice(0, 80);
}

/** Construye (o actualiza) el registro de la comida puntual a partir de los ingredientes. */
export function buildMealEntry(
  data: Pick<AppData, 'customFoods'>,
  p: { date: ISODate; slot: MealSlot; items: DishIngredient[]; name?: string },
  existing?: FoodLogEntry,
): MealDraftResult {
  const invalid: string[] = [];
  const items = [];
  let total: Macros = ZERO;
  for (const it of p.items) {
    const food = getFood(data, it.foodId);
    const amount = food && it.quantity > 0 ? toBaseAmount(food, it.quantity, it.unit) : null;
    if (!food || amount === null || !(amount > 0)) {
      invalid.push(food?.name ?? it.foodId);
      continue;
    }
    items.push({ foodId: food.id, quantity: it.quantity, unit: it.unit, amount, per100: { ...food.per100 } });
    total = addMacros(total, scaleMacros(food.per100, amount / 100));
  }
  const now = new Date().toISOString();
  const entry: FoodLogEntry = {
    id: existing?.id ?? uid('log'),
    date: p.date,
    slot: p.slot,
    foodId: '',
    amount: 1,
    createdAt: existing?.createdAt ?? now,
    method: 'puntual',
    items,
    snapshot: { name: mealName(data, p.items, p.name), perServing: total, complete: invalid.length === 0, at: now },
    ...(existing?.savedDishId ? { savedDishId: existing.savedDishId } : {}),
  };
  return { entry, invalid };
}

/** Guarda el registro en el día: si ya existe (edición) lo sustituye; nunca lo duplica. */
export function upsertMealEntry(d: AppData, entry: FoodLogEntry): void {
  const i = d.log.findIndex((l) => l.id === entry.id);
  if (i >= 0) d.log[i] = entry;
  else d.log.push(entry);
}

const DISH_CATEGORY: Record<MealSlot, DishDraft['category']> = { desayuno: 'desayuno', mediamanana: 'snack', comida: 'comida', merienda: 'merienda', cena: 'cena' };

/**
 * «Guardar como plato» (voluntario): crea un plato en «Mis platos» con los ingredientes y cantidades
 * de la comida. Si ya se guardó y el plato sigue existiendo, devuelve ese plato (no lo duplica).
 */
export function saveMealAsDish(d: AppData, entryId: string, name: string, today: ISODate): Recipe | null {
  const entry = d.log.find((l) => l.id === entryId);
  if (!entry?.items?.length) return null;
  const already = entry.savedDishId ? d.customRecipes.find((r) => r.id === entry.savedDishId) : undefined;
  if (already) return already;
  const draft: DishDraft = {
    ...emptyDraft(),
    id: uid('dish'),
    name: name.trim().slice(0, 80) || entry.snapshot?.name || 'Mi plato',
    category: DISH_CATEGORY[entry.slot],
    servings: 1,
    items: entry.items.map((i) => ({ foodId: i.foodId, quantity: i.quantity, unit: i.unit })),
  };
  const recipe = saveDish(d, draft, today);
  entry.savedDishId = recipe.id;
  return recipe;
}

/** Desglose de una comida puntual: cada ingrediente con sus valores. */
export function mealBreakdown(data: Pick<AppData, 'customFoods'>, entry: FoodLogEntry) {
  return (entry.items ?? []).map((i) => ({ ...i, food: getFood(data, i.foodId), macros: scaleMacros(i.per100, i.amount / 100) }));
}
