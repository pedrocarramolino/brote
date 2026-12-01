import type { AppData, Recipe } from '../types';
import { familyOf } from './equivalences';
import { getFood } from './catalog';
import { recipeFit } from './nutrition';

/**
 * Despensa: lo que el usuario tiene en casa. Sirve para ver qué recetas de la biblioteca se
 * pueden cocinar ya y cuáles solo les falta uno o dos ingredientes. No usa IA ni inventa nada.
 */

/** Se dan por hechos: el aceite de oliva y lo que va en gramos mínimos (especias, un chorrito). */
export const STAPLES = new Set(['aceite']);
/** Ingredientes de menos de estos gramos por ración no cuentan como «que falta». */
export const MIN_GRAMS = 5;
/** Familias en las que un alimento sirve por otro de la misma familia (pan integral por pan, lentejas por garbanzos…). */
const INTERCHANGEABLE = new Set(['panes', 'granos', 'legumbres', 'leches', 'yogures', 'frutos_secos']);

/** Alimentos sugeridos al empezar la despensa (solo los que existen en la base). */
export const PANTRY_STARTERS = ['huevo', 'pollo', 'pasta', 'arroz', 'pan', 'patata', 'lentejas', 'garbanzos', 'tomate', 'cebolla', 'ajo', 'zanahoria', 'lechuga', 'calabacin', 'pimiento', 'espinacas', 'leche', 'yogur', 'queso_fresco', 'manzana', 'platano', 'limon'];

export interface PantryMatch {
  recipe: Recipe;
  /** ingredientes que faltan (id y nombre) */
  missing: { foodId: string; name: string }[];
}

function hasFood(pantry: Set<string>, foodId: string): boolean {
  if (pantry.has(foodId) || STAPLES.has(foodId)) return true;
  const fam = familyOf(foodId);
  if (!fam || !INTERCHANGEABLE.has(fam.id)) return false;
  for (const p of pantry) if (familyOf(p)?.id === fam.id) return true;
  return false;
}

/** Ingredientes que cuentan para la receta según la despensa. */
export function pantryMatch(data: Pick<AppData, 'customFoods'>, recipe: Recipe, pantry: string[]): PantryMatch {
  const set = new Set(pantry);
  const missing = recipe.ingredients
    .filter((i) => i.amount >= MIN_GRAMS && !hasFood(set, i.foodId))
    .map((i) => ({ foodId: i.foodId, name: getFood(data, i.foodId)?.name ?? i.foodId }));
  return { recipe, missing };
}

/** Primero comidas y cenas; después desayunos, meriendas y picoteo. */
const mealRank = (r: Recipe) => (r.category === 'comida' || r.category === 'cena' ? 0 : 1);

/** Recetas compatibles con tu dieta que se pueden hacer con la despensa, o con como mucho `maxMissing` ingredientes que faltan. */
export function cookableRecipes(data: AppData, recipes: Recipe[], maxMissing = 2): PantryMatch[] {
  if (!data.pantry?.length) return [];
  return recipes
    .filter((r) => recipeFit(data, r, data.profile).ok)
    .map((r) => pantryMatch(data, r, data.pantry ?? []))
    .filter((m) => m.missing.length <= maxMissing)
    .sort((a, b) =>
      a.missing.length - b.missing.length ||
      mealRank(a.recipe) - mealRank(b.recipe) ||
      a.recipe.name.localeCompare(b.recipe.name, 'es'));
}
