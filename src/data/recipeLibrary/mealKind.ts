import type { MealKind, MealSlot, Recipe } from '../../types';
import { BASE_FOODS } from '../foods';

/**
 * Clasificación comida / cena por la COMPOSICIÓN de la receta, como lo haría un nutricionista:
 * - «comida»: plato contundente (≥ 650 kcal por ración, arroz o pasta ≥ 60 g en crudo, legumbre seca
 *   ≥ 55 g o cocida ≥ 200 g, gnocchi ≥ 160 g, grasa ≥ 32 g, o guiso de cuchara con embutido).
 * - «cena»: plato ligero (< 350 kcal) o ligero y con pocos hidratos (< 480 kcal, sin arroz, pasta ni legumbre apreciables,
 *   patata < 120 g y pan ≤ 45 g): pescado o huevo con verdura, cremas, ensaladas…
 * - «ambas»: el resto (pescado con patatas, sopas, ensaladas completas, hamburguesa o pizza moderadas…).
 * Las cantidades de la biblioteca están en crudo; la energía sale de los ingredientes (BEDCA/USDA).
 */
const foods = new Map(BASE_FOODS.map((f) => [f.id, f]));
const DRY_CEREAL = /^(arroz|arroz_integral|arroz_basmati|pasta|pasta_integral|pasta_huevo|fideos_arroz|quinoa|cuscus|bulgur|mijo|semola)$/;
const DRY_LEGUME = /^(lentejas_secas|garbanzos_secos|alubias_secas)$/;
const COOKED_LEGUME = /^(lentejas|garbanzos|alubias|alubias_rojas|alubias_negras)$/;
const BREAD = /^(pan|pan_integral|pan_centeno|pan_pita|pan_burger|pan_hamburguesa|masa_pizza|tortilla_trigo)$/;
const FATTY_MEAT = /^(chorizo|morcilla|panceta|tocino|costillas_cerdo|lacon|sobrasada|longaniza|bacon)$/;

export interface MealProfile {
  kcal: number;
  fat: number;
  dryCereal: number;
  dryLegume: number;
  cookedLegume: number;
  potato: number;
  gnocchi: number;
  bread: number;
  fattyMeat: number;
}

export function mealProfile(r: Pick<Recipe, 'ingredients'>): MealProfile {
  const p: MealProfile = { kcal: 0, fat: 0, dryCereal: 0, dryLegume: 0, cookedLegume: 0, potato: 0, gnocchi: 0, bread: 0, fattyMeat: 0 };
  for (const i of r.ingredients) {
    const f = foods.get(i.foodId);
    if (f) {
      p.kcal += (f.per100.kcal * i.amount) / 100;
      p.fat += (f.per100.fat * i.amount) / 100;
    }
    if (DRY_CEREAL.test(i.foodId)) p.dryCereal += i.amount;
    if (DRY_LEGUME.test(i.foodId)) p.dryLegume += i.amount;
    if (COOKED_LEGUME.test(i.foodId)) p.cookedLegume += i.amount;
    if (i.foodId === 'patata' || i.foodId === 'boniato') p.potato += i.amount;
    if (i.foodId === 'gnocchi') p.gnocchi += i.amount;
    if (BREAD.test(i.foodId)) p.bread += i.amount;
    if (FATTY_MEAT.test(i.foodId)) p.fattyMeat += i.amount;
  }
  return p;
}

/** Comida, cena o ambas a partir de la composición. */
export function mealKindOf(r: Pick<Recipe, 'ingredients' | 'tags'>): MealKind {
  const p = mealProfile(r);
  const heavy =
    p.kcal >= 650 || p.dryCereal >= 60 || p.dryLegume >= 55 || p.cookedLegume >= 200 || p.gnocchi >= 160 || p.fat >= 32 || (r.tags.includes('cuchara') && p.fattyMeat >= 15);
  if (heavy) return 'comida';
  if (p.kcal < 350) return 'cena'; // demasiado ligero para ser la comida principal del día
  const light = p.kcal < 480 && p.dryCereal < 25 && p.dryLegume < 25 && p.cookedLegume < 100 && p.potato < 120 && p.gnocchi < 100 && p.bread <= 45;
  return light ? 'cena' : 'ambas';
}

const ORDER: MealSlot[] = ['desayuno', 'mediamanana', 'comida', 'merienda', 'cena'];

/** Ajusta las franjas de comida y cena de las recetas principales a su clasificación (las demás franjas no cambian). */
export function classifyMeal(r: Recipe): Recipe {
  if (r.category !== 'comida' && r.category !== 'cena') return r;
  const kind = mealKindOf(r);
  const slots = new Set<MealSlot>(r.slots.filter((s) => s !== 'comida' && s !== 'cena'));
  if (kind !== 'cena') slots.add('comida');
  if (kind !== 'comida') slots.add('cena');
  return { ...r, mealKind: kind, slots: ORDER.filter((s) => slots.has(s)) };
}

export const MEAL_KIND_LABEL: Record<MealKind, string> = { comida: 'Comida', cena: 'Cena', ambas: 'Comida o cena' };
